import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Controller, ForbiddenException, Get, NotFoundException, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { PrismaService } from '../../core/database/prisma.service.js';
import { UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { ExportacionService } from './exportacion.service.js';
import { filtro, formatoSchema, type Exportable, type FiltroAplicado } from './exportacion.types.js';

const exportarCatalogoSchema = z.object({
  formato: formatoSchema,
  q: z.string().trim().max(100).optional().default(''),
});
type ExportarCatalogoQuery = z.infer<typeof exportarCatalogoSchema>;

const contiene = (q: string) => ({ contains: q });

/**
 * GET /api/catalogos/exportar/:catalogo?formato=pdf|excel&q=texto
 * catalogo: tipos | presentaciones | laboratorios | servicios | proveedores
 * Cada uno pide el mismo permiso que su pantalla.
 */
@ApiTags('catalogos')
@ApiBearerAuth()
@Controller('catalogos/exportar')
export class CatalogosExportarController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exportacion: ExportacionService,
  ) {}

  private readonly catalogos: Record<string, { permiso: string; armar: (q: string) => Promise<Omit<Exportable, 'filtros'>> }> = {
    tipos: {
      permiso: 'tipos',
      armar: async (q) => {
        const filas = await this.prisma.tipo.findMany({
          where: { activo: true, ...(q ? { nombre: contiene(q) } : {}) },
          orderBy: { nombre: 'asc' },
          include: { _count: { select: { productos: { where: { activo: true } } } } },
        });
        return {
          titulo: 'Tipos de producto',
          archivo: 'tipos',
          columnas: [{ titulo: 'Nombre', ancho: 40 }, { titulo: 'Productos', ancho: 12, tipo: 'entero' }],
          filas: filas.map((t) => [t.nombre, t._count.productos]),
        };
      },
    },
    presentaciones: {
      permiso: 'presentacion',
      armar: async (q) => {
        const filas = await this.prisma.presentacion.findMany({
          where: { activo: true, ...(q ? { OR: [{ nombre: contiene(q) }, { nombreCorto: contiene(q) }] } : {}) },
          orderBy: { nombre: 'asc' },
          include: { _count: { select: { productos: { where: { activo: true } } } } },
        });
        return {
          titulo: 'Presentaciones',
          archivo: 'presentaciones',
          columnas: [{ titulo: 'Nombre', ancho: 34 }, { titulo: 'Abreviatura', ancho: 14 }, { titulo: 'Productos', ancho: 12, tipo: 'entero' }],
          filas: filas.map((p) => [p.nombre, p.nombreCorto, p._count.productos]),
        };
      },
    },
    laboratorios: {
      permiso: 'laboratorios',
      armar: async (q) => {
        const filas = await this.prisma.laboratorio.findMany({
          where: { activo: true, ...(q ? { OR: [{ nombre: contiene(q) }, { direccion: contiene(q) }] } : {}) },
          orderBy: { nombre: 'asc' },
          include: { _count: { select: { productos: { where: { producto:{activo: true} } } } } },
        });
        return {
          titulo: 'Laboratorios',
          archivo: 'laboratorios',
          columnas: [{ titulo: 'Nombre', ancho: 30 }, { titulo: 'Dirección', ancho: 40 }, { titulo: 'Productos', ancho: 12, tipo: 'entero' }],
          filas: filas.map((l) => [l.nombre, l.direccion || '—', l._count.productos]),
        };
      },
    },
    servicios: {
      permiso: 'servicios',
      armar: async (q) => {
        const filas = await this.prisma.servicio.findMany({
          where: { activo: true, ...(q ? { nombre: contiene(q) } : {}) },
          orderBy: { nombre: 'asc' },
          include: { _count: { select: { detalles: { where: { venta: { activo: true, anulada: false } } } } } },
        });
        return {
          titulo: 'Servicios',
          archivo: 'servicios',
          columnas: [{ titulo: 'Servicio', ancho: 40 }, { titulo: 'Precio sugerido (Bs)', ancho: 18, tipo: 'dinero' }, { titulo: 'Veces vendido', ancho: 14, tipo: 'entero' }],
          filas: filas.map((s) => [s.nombre, s.precioCentavos / 100, s._count.detalles]),
        };
      },
    },
    'categorias-gasto': {
      permiso: 'gastos',
      armar: async (q) => {
        const filas = await this.prisma.categoriaGasto.findMany({
          where: { activo: true, ...(q ? { nombre: contiene(q) } : {}) },
          orderBy: { nombre: 'asc' },
          include: { gastos: { where: { anulado: false }, select: { montoCentavos: true } } },
        });
        return {
          titulo: 'Categorías de gasto',
          archivo: 'categorias-gasto',
          columnas: [{ titulo: 'Categoría', ancho: 40 }, { titulo: 'Gastos', ancho: 10, tipo: 'entero' }, { titulo: 'Total gastado (Bs)', ancho: 18, tipo: 'dinero' }],
          filas: filas.map((c) => [c.nombre, c.gastos.length, c.gastos.reduce((s, g) => s + g.montoCentavos, 0) / 100]),
        };
      },
    },
    'categorias-ingreso': {
      permiso: 'ingresos',
      armar: async (q) => {
        const filas = await this.prisma.categoriaIngreso.findMany({
          where: { activo: true, ...(q ? { nombre: contiene(q) } : {}) },
          orderBy: { nombre: 'asc' },
          include: { ingresos: { where: { anulado: false }, select: { montoCentavos: true } } },
        });
        return {
          titulo: 'Categorías de ingreso',
          archivo: 'categorias-ingreso',
          columnas: [{ titulo: 'Categoría', ancho: 40 }, { titulo: 'Ingresos', ancho: 10, tipo: 'entero' }, { titulo: 'Total ingresado (Bs)', ancho: 18, tipo: 'dinero' }],
          filas: filas.map((c) => [c.nombre, c.ingresos.length, c.ingresos.reduce((s, g) => s + g.montoCentavos, 0) / 100]),
        };
      },
    },
    proveedores: {
      permiso: 'compras',
      armar: async (q) => {
        const filas = await this.prisma.proveedor.findMany({
          where: { activo: true, ...(q ? { OR: [{ nombre: contiene(q) }, { nit: contiene(q) }, { telefono: contiene(q) }] } : {}) },
          orderBy: { nombre: 'asc' },
          include: { _count: { select: { compras: { where: { anulada: false } } } } },
        });
        return {
          titulo: 'Proveedores',
          archivo: 'proveedores',
          columnas: [
            { titulo: 'Nombre', ancho: 30 },
            { titulo: 'NIT', ancho: 14 },
            { titulo: 'Teléfono', ancho: 14 },
            { titulo: 'Dirección', ancho: 34 },
            { titulo: 'Compras', ancho: 10, tipo: 'entero' },
          ],
          filas: filas.map((p) => [p.nombre, p.nit || '—', p.telefono || '—', p.direccion || '—', p._count.compras]),
        };
      },
    },
  };

  @Get(':catalogo')
  async exportar(
    @Param('catalogo') catalogo: string,
    @Query({ schema: exportarCatalogoSchema }) query: ExportarCatalogoQuery,
    @UsuarioActual() usuario: UsuarioSesion,
    @Res() res: Response,
  ) {
    const definicion = this.catalogos[catalogo];
    if (!definicion) throw new NotFoundException('Catálogo no encontrado');
    if (!usuario.esAdmin && !usuario.permisos.includes(definicion.permiso)) {
      throw new ForbiddenException('No tienes permiso para exportar este catálogo.');
    }
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    await this.exportacion.enviar(res, query.formato, { ...(await definicion.armar(query.q)), filtros }, usuario);
  }
}
