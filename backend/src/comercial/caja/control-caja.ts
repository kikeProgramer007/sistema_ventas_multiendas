import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { hoyLocal } from '../../shared/utilidades/fechas.js';

/** true si la caja se abrió un día anterior a hoy (hora local de la farmacia). */
export function esDeDiaAnterior(abiertaEn: Date) {
  return abiertaEn.toLocaleDateString('en-CA') < hoyLocal();
}

/** Configuración > Control de caja: las compras pagadas en efectivo salen de la caja. */
export async function comprasDescuentanCaja(prisma: PrismaService | Prisma.TransactionClient): Promise<boolean> {
  const config = await prisma.configuracion.findFirst({ where: { activo: true }, orderBy: { id: 'asc' }, select: { comprasDescuentanCaja: true } });
  return config?.comprasDescuentanCaja ?? false;
}

/**
 * Si la farmacia eligió "no dejar vender" y la caja quedó abierta de un día anterior,
 * corta la operación: hay que cerrarla (contando el efectivo) y abrir una nueva.
 * Se usa al vender y al mover efectivo de la caja (gastos y otros ingresos en efectivo).
 */
export async function exigirCajaDelDia(prisma: PrismaService | Prisma.TransactionClient, turno: { abiertaEn: Date }) {
  if (!esDeDiaAnterior(turno.abiertaEn)) return;
  const config = await prisma.configuracion.findFirst({ where: { activo: true }, orderBy: { id: 'asc' }, select: { cajaDiaAnterior: true } });
  if ((config?.cajaDiaAnterior ?? 'avisar') !== 'bloquear') return;
  const f = turno.abiertaEn;
  // "domingo 29/11 a las 18:30"
  const desde = `${f.toLocaleDateString('es-BO', { weekday: 'long', day: '2-digit', month: '2-digit' }).replace(',', '')} a las ${f.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
  throw new ConflictException({
    message: `Tu caja está abierta desde el ${desde}. Ciérrala (cuenta el efectivo) y abre una nueva para seguir vendiendo hoy.`,
    codigo: 'CAJA_DIA_ANTERIOR',
  });
}
