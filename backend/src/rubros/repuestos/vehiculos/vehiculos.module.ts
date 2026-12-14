import { Module, Controller, Get, Post, Body, Injectable, ConflictException, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { RequierePermiso, UsuarioActual } from '../../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../../core/auth/auth.types.js';
import { RequiereModulo } from '../../../sistema/modulos/modulo.guard.js';
import { registrarCambio } from '../../../core/auditoria/auditoria.js';
import { ExportacionService } from '../../../shared/exportacion/exportacion.service.js';
import { filtro, formatoSchema, MAXIMO_FILAS, type Exportable, type FiltroAplicado } from '../../../shared/exportacion/exportacion.types.js';
const nombre = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^,]+$/);
const anio = z.number().int().min(1900).max(2100).nullable();
const ficha = z
  .object({
    etiqueta: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .regex(/^[^,]+$/)
      .optional(),
    marca: nombre,
    modelo: nombre,
    motor: nombre.or(z.literal('')),
    desde: anio,
    hasta: anio,
  })
  .refine((v) => !v.desde || !v.hasta || v.desde <= v.hasta, { message: 'El año inicial debe ser menor o igual al final' });
type Ficha = z.infer<typeof ficha>;
const exportarVehiculos = z.object({
  formato: formatoSchema,
  q: z.string().trim().max(100).optional().default(''),
  marca: z.string().trim().max(80).optional().default(''),
  compatibles: z.enum(['', 'con', 'sin']).optional().default(''),
});
type ExportarVehiculos = z.infer<typeof exportarVehiculos>;
type VersionLista = Awaited<ReturnType<VehiculosService['listar']>>[number];
function textoVersion(v: VersionLista) {
  return [
    v.etiqueta,
    v.modelo?.marca.nombre,
    v.modelo?.nombre,
    v.motor,
    v.desde,
    v.hasta,
    ...v.aplicaciones.map((a) => a.repuesto.producto.codigo),
  ]
    .join(' ')
    .toLowerCase();
}
function filtrarVersiones(lista: VersionLista[], query: Pick<ExportarVehiculos, 'q' | 'marca' | 'compatibles'>) {
  const q = query.q.trim().toLowerCase();
  return lista.filter((v) => {
    if (q && !textoVersion(v).includes(q)) return false;
    if (query.marca === '__sin__' && v.modelo) return false;
    if (query.marca && query.marca !== '__sin__' && v.modelo?.marca.nombre !== query.marca) return false;
    if (query.compatibles === 'con' && v.aplicaciones.length === 0) return false;
    if (query.compatibles === 'sin' && v.aplicaciones.length > 0) return false;
    return true;
  });
}
@Injectable()
class VehiculosService {
  constructor(private db: PrismaService) {}
  listar() {
    return this.db.versionVehiculo.findMany({
      orderBy: { etiqueta: 'asc' },
      include: {
        modelo: { include: { marca: true } },
        aplicaciones: {
          where: { repuesto: { producto: { activo: true } } },
          select: { repuesto: { select: { producto: { select: { codigo: true, descripcion: true, existencia: true } } } } },
        },
      },
    });
  }
  guardar(d: Ficha, u: UsuarioSesion) {
    return this.db.$transaction(async (tx) => {
      const marca = await tx.marcaVehiculo.upsert({ where: { nombre: d.marca }, create: { nombre: d.marca }, update: {} });
      const datos = { marcaId: marca.id, nombre: d.modelo };
      const modelo = await tx.modeloVehiculo.upsert({ where: { marcaId_nombre: datos }, create: datos, update: {} });
      const etiqueta =
        d.etiqueta ??
        [d.marca, d.modelo, d.motor, d.desde || d.hasta ? [d.desde ?? '…', d.hasta ?? '…'].join('–') : '']
          .filter(Boolean)
          .join(' ');
      const campos = { modeloId: modelo.id, motor: d.motor || null, desde: d.desde, hasta: d.hasta };
      if (d.etiqueta) await tx.versionVehiculo.update({ where: { etiqueta }, data: campos });
      else {
        if (await tx.versionVehiculo.findUnique({ where: { etiqueta } }))
          throw new ConflictException('La versión ya existe. Selecciona Editar para clasificarla.');
        await tx.versionVehiculo.create({ data: { etiqueta, ...campos } });
      }
      await registrarCambio(tx, u.id, 'VEHICULO_GUARDADO', { etiqueta, marca: d.marca, modelo: d.modelo });
      return { etiqueta };
    });
  }
  async exportar(query: ExportarVehiculos): Promise<Exportable> {
    const lista = filtrarVersiones(await this.listar(), query);
    const recortado = lista.length > MAXIMO_FILAS;
    const filas = lista.slice(0, MAXIMO_FILAS);
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Marca', query.marca === '__sin__' ? 'Sin clasificar' : query.marca || null);
    filtro(filtros, 'Repuestos', query.compatibles === 'con' ? 'Con repuestos' : query.compatibles === 'sin' ? 'Sin repuestos' : null);
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    return {
      titulo: 'Vehículos',
      archivo: 'vehiculos',
      filtros,
      horizontal: true,
      columnas: [
        { titulo: 'Referencia', ancho: 28 },
        { titulo: 'Marca', ancho: 16 },
        { titulo: 'Modelo', ancho: 16 },
        { titulo: 'Motor', ancho: 14 },
        { titulo: 'Desde', ancho: 10, tipo: 'entero' },
        { titulo: 'Hasta', ancho: 10, tipo: 'entero' },
        { titulo: 'Repuestos compatibles', ancho: 36 },
      ],
      filas: filas.map((v) => [
        v.etiqueta,
        v.modelo?.marca.nombre ?? 'Sin clasificar',
        v.modelo?.nombre ?? '—',
        v.motor || '—',
        v.desde,
        v.hasta,
        v.aplicaciones.map((a) => `${a.repuesto.producto.codigo} · ${a.repuesto.producto.descripcion}`).join(', ') || '—',
      ]),
      recortado,
    };
  }
}
@RequiereModulo('vehiculos')
@RequierePermiso('productos')
@Controller('vehiculos')
class VehiculosController {
  constructor(
    private servicio: VehiculosService,
    private exportacion: ExportacionService,
  ) {}
  @Get('exportar')
  async exportar(@Query({ schema: exportarVehiculos }) query: ExportarVehiculos, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    await this.exportacion.enviar(res, query.formato, await this.servicio.exportar(query), usuario);
  }
  @Get() listar() {
    return this.servicio.listar();
  }
  @Post() guardar(@Body({ schema: ficha }) d: Ficha, @UsuarioActual() u: UsuarioSesion) {
    return this.servicio.guardar(d, u);
  }
}
@Module({ controllers: [VehiculosController], providers: [VehiculosService] })
export class VehiculosModule {}
