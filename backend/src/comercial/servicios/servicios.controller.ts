import {RequiereModulo} from '../../sistema/modulos/modulo.guard.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, NotFoundException, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';


import { z } from 'zod';
import { PrismaService } from '../../core/database/prisma.service.js';
import { RequierePermiso } from '../../core/auth/auth.decorators.js';
import { aMonto, montoSchema } from '../../shared/utilidades/dinero.js';
import { ICONOS_SERVICIO, ICONO_PREDETERMINADO } from './iconos-servicio.js';

/** Días hacia atrás para ordenar por "más vendidos". */
const DIAS_POPULARIDAD = 30;

const servicioSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
  // Precio sugerido; en caja se puede cambiar. 0 = se define al cobrar.
  precio: montoSchema('Ingresa un precio válido'),
  icono: z.enum(ICONOS_SERVICIO, { error: 'Elige un ícono de la lista' }).optional().default(ICONO_PREDETERMINADO),
});
type ServicioDto = z.infer<typeof servicioSchema>;

// /api/servicios
// Listar: cualquier usuario con sesión (lo usa la caja).
// Crear, editar y desactivar: permiso "servicios".
@RequiereModulo('servicios')
@ApiTags('servicios')
@ApiBearerAuth()
@Controller('servicios')
export class ServiciosController {
  constructor(private readonly prisma: PrismaService) {}

  // Primero los más vendidos de los últimos 30 días (así en la caja los de uso diario quedan a mano); luego por nombre.
  @Get()
  async listar() {
    const desde = new Date(Date.now() - DIAS_POPULARIDAD * 86_400_000);
    const [servicios, ventas] = await Promise.all([
      this.prisma.servicio.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
      this.prisma.detalleVenta.groupBy({
        by: ['servicioId'],
        where: { servicioId: { not: null }, venta: { anulada: false, activo: true, fecha: { gte: desde } } },
        _sum: { cantidad: true },
      }),
    ]);
    const vendidos = new Map(ventas.map((v) => [v.servicioId, v._sum.cantidad ?? 0]));
    return servicios
      .map((s) => ({ ...formatear(s), vendidosMes: vendidos.get(s.id) ?? 0 }))
      .sort((a, b) => b.vendidosMes - a.vendidosMes || a.nombre.localeCompare(b.nombre, 'es'));
  }

  @RequierePermiso('servicios')
  @Post()
  async crear(@Body({ schema: servicioSchema }) dto: ServicioDto) {
    return formatear(await this.prisma.servicio.create({ data: { nombre: dto.nombre, precioCentavos: dto.precio, icono: dto.icono } }));
  }

  @RequierePermiso('servicios')
  @Patch(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body({ schema: servicioSchema }) dto: ServicioDto) {
    await this.buscarActivo(id);
    return formatear(await this.prisma.servicio.update({ where: { id }, data: { nombre: dto.nombre, precioCentavos: dto.precio, icono: dto.icono } }));
  }

  // Las ventas anteriores conservan el nombre del servicio, por eso siempre se puede desactivar.
  @RequierePermiso('servicios')
  @Delete(':id')
  async desactivar(@Param('id', ParseIntPipe) id: number) {
    await this.buscarActivo(id);
    await this.prisma.servicio.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActivo(id: number) {
    const servicio = await this.prisma.servicio.findFirst({ where: { id, activo: true } });
    if (!servicio) throw new NotFoundException('Servicio no encontrado');
    return servicio;
  }
}

function formatear(s: { id: number; nombre: string; precioCentavos: number; icono: string }) {
  return { id: s.id, nombre: s.nombre, precio: aMonto(s.precioCentavos), precioCentavos: s.precioCentavos, icono: s.icono };
}
