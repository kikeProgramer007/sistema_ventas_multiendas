import { z } from 'zod';
import { crearVentaSchema } from '../ventas/ventas.schemas.js';
export const nueva = crearVentaSchema.pick({ items: true, clienteId: true }).extend({
  dias: z.number().int().min(1).max(365),
  observaciones: z.string().trim().max(500),
  borrador: z.boolean(),
  editar: z.object({ id: z.number().int().positive(), revision: z.number().int().positive() }).optional(),
});
export const cambio = z.object({ estado: z.enum(['PENDIENTE', 'APROBADA', 'ANULADA', 'RECHAZADA']) });
export const cobro = crearVentaSchema.pick({ pago: true, importeRecibido: true });
