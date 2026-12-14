import { BadRequestException } from '@nestjs/common';
import { aMonto } from './dinero.js';

/** Formas de pago de gastos y otros ingresos (las mismas de ventas y compras). */
export const METODOS_PAGO = ['efectivo', 'qr', 'mixto'] as const;
export type MetodoPago = (typeof METODOS_PAGO)[number];

/**
 * Parte en efectivo y parte por QR de un monto (en centavos). En mixto se indica lo pagado por QR,
 * que debe ser mayor a 0 y menor al total; el resto es efectivo.
 */
export function repartirMonto(metodo: MetodoPago, monto: number, montoQr: number | undefined): { efectivo: number; qr: number } {
  if (metodo === 'efectivo') return { efectivo: monto, qr: 0 };
  if (metodo === 'qr') return { efectivo: 0, qr: monto };
  if (montoQr === undefined || montoQr <= 0 || montoQr >= monto) {
    throw new BadRequestException(`En pago mixto, lo pagado por QR debe ser mayor a 0 y menor al total (Bs ${aMonto(monto)}).`);
  }
  return { efectivo: monto - montoQr, qr: montoQr };
}

/** Suma de efectivo y QR a partir de las sumas guardadas (monto total y parte QR). */
export function partesDeSuma(suma: { montoCentavos: number | null; montoQrCentavos: number | null }) {
  const total = suma.montoCentavos ?? 0;
  const qr = suma.montoQrCentavos ?? 0;
  return { total, efectivo: total - qr, qr };
}
