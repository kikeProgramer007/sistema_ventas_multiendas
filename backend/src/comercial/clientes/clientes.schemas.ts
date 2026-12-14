import { z } from 'zod';
import { listadoSchema } from '../../shared/utilidades/paginacion.js';
import { formatoSchema } from '../../shared/exportacion/exportacion.types.js';

// GET /api/clientes?compras=con|sin&desde&hasta  -> el período cuenta las compras hechas en esas fechas
export const listadoClientesSchema = listadoSchema.extend({
  compras: z.enum(['con', 'sin'], { error: 'Filtro de compras no válido' }).optional(),
  desde: z.iso.date('Fecha no válida').optional(),
  hasta: z.iso.date('Fecha no válida').optional(),
});
export type ListadoClientesQuery = z.infer<typeof listadoClientesSchema>;

export const exportarClientesSchema = listadoClientesSchema.extend({ formato: formatoSchema });
export type ExportarClientesQuery = z.infer<typeof exportarClientesSchema>;

export const clienteSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
  telefono: z
    .string()
    .trim()
    .max(20, 'Máximo 20 caracteres')
    .regex(/^[0-9+\-\s()]*$/, 'Solo números, espacios y + - ( )')
    .optional()
    .default(''),
  direccion: z.string().trim().max(200, 'Máximo 200 caracteres').optional().default(''),
});
export type ClienteDto = z.infer<typeof clienteSchema>;

/** Cliente creado por el seed para ventas sin cliente registrado. No se puede eliminar. */
export const CLIENTE_GENERAL_ID = 1;
