import { z } from 'zod';
import { montoSchema } from '../../shared/utilidades/dinero.js';

export const arqueoSchema = z.object({
  fecha: z.iso.date('Fecha no válida'),
  // Opcional: solo las ventas de un vendedor
  usuarioId: z.coerce.number().int().min(1).optional(),
  // Opcional: arqueo de una caja (por su id). Sin esto, el administrador ve todo el día.
  turnoId: z.coerce.number().int().min(1).optional(),
  // Opcional (PDF): efectivo contado en caja, para mostrar sobrante o faltante
  contado: montoSchema('Monto contado no válido').optional(),
});
export type ArqueoQuery = z.infer<typeof arqueoSchema>;

// GET /api/caja/arqueo/detalle?fecha&turnoId&usuarioId&tipo=… -> lista detrás de un monto del arqueo
export const TIPOS_DETALLE_ARQUEO = ['ventas', 'anuladas', 'productos', 'servicios', 'gastos', 'ingresos', 'compras'] as const;
export const detalleArqueoSchema = arqueoSchema.extend({
  tipo: z.enum(TIPOS_DETALLE_ARQUEO, { error: 'Detalle no válido' }),
});
export type DetalleArqueoQuery = z.infer<typeof detalleArqueoSchema>;

export const abrirTurnoSchema = z.object({
  // Fondo de cambio con el que se abre la caja
  montoInicial: montoSchema('Monto inicial no válido').optional().default(0),
  // Saldo de la cuenta QR al abrir (referencia)
  montoInicialQr: montoSchema('Saldo QR inicial no válido').optional().default(0),
});
export type AbrirTurnoDto = z.infer<typeof abrirTurnoSchema>;

export const cerrarTurnoSchema = z.object({
  // Efectivo contado al cerrar (incluye el fondo inicial)
  contado: montoSchema('Ingresa el efectivo contado'),
  observacion: z.string().trim().max(300, 'Máximo 300 caracteres').optional().default(''),
});
export type CerrarTurnoDto = z.infer<typeof cerrarTurnoSchema>;

export const periodoTurnosSchema = z.object({ desde: z.iso.date().optional(), hasta: z.iso.date().optional() });
export type PeriodoTurnosQuery = z.infer<typeof periodoTurnosSchema>;

export const fechaSchema = z.object({ fecha: z.iso.date('Fecha no válida') });
export type FechaQuery = z.infer<typeof fechaSchema>;
