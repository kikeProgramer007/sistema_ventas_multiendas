import type { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { partesDeSuma } from '../../shared/utilidades/pago-mixto.js';

/**
 * Efectivo que hay en una caja abierta: fondo + efectivo cobrado + otros ingresos en efectivo
 * − gastos en efectivo − compras pagadas con efectivo de la caja.
 */
export async function efectivoEnCaja(prisma: PrismaService | Prisma.TransactionClient, turno: { id: number; montoInicialCentavos: number }) {
  const [ventas, gastos, ingresos, compras] = await Promise.all([
    prisma.venta.aggregate({ where: { turnoId: turno.id, anulada: false, activo: true }, _sum: { pagoEfectivoCentavos: true } }),
    prisma.gasto.aggregate({ where: { turnoId: turno.id, anulado: false }, _sum: { montoCentavos: true, montoQrCentavos: true } }),
    prisma.otroIngreso.aggregate({ where: { turnoId: turno.id, anulado: false }, _sum: { montoCentavos: true, montoQrCentavos: true } }),
    prisma.compra.aggregate({ where: { turnoId: turno.id, anulada: false }, _sum: { pagoEfectivoCentavos: true } }),
  ]);
  return (
    turno.montoInicialCentavos +
    (ventas._sum.pagoEfectivoCentavos ?? 0) +
    partesDeSuma(ingresos._sum).efectivo -
    partesDeSuma(gastos._sum).efectivo -
    (compras._sum.pagoEfectivoCentavos ?? 0)
  );
}
