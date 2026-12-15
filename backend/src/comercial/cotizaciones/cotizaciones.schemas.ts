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

/** Catálogo con imágenes: filtros comunes; los del rubro llegan como claves sueltas (texto corto). */
export const catalogo = z.looseObject({
  q: z.string().trim().max(100).optional().default(''),
  categoria: z.coerce.number().int().positive().optional(),
  conStock: z.enum(['1', '0']).optional().default('0'),
  orden: z.enum(['nombre', 'precio', 'precioDesc', 'stock']).optional().default('nombre'),
  pagina: z.coerce.number().int().min(1).optional().default(1),
  porPagina: z.coerce.number().int().min(4).max(96).optional().default(24),
});
