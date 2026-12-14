import { z } from 'zod';
export const opciones = z.object({
  sinStock:z.boolean().optional(),vehiculos:z.boolean().optional(),diasCotizacion:z.number().int().min(1).max(365).optional(),
  servicios: z.boolean(),
  cotizaciones: z.boolean(),
  vencimientos: z.boolean().optional(),
  empaques: z.boolean().optional(),
});
export type OpcionesTienda = z.infer<typeof opciones>;
