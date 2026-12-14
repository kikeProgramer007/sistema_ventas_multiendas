import { z } from 'zod';

// GET /api/notificaciones?estado=no_leidas&pagina=1&porPagina=20
export const listarNotificacionesSchema = z.object({
  estado: z.enum(['todas', 'no_leidas'], { error: 'Estado no válido' }).optional().default('todas'),
  pagina: z.coerce.number({ error: 'Página no válida' }).int().min(1).optional().default(1),
  porPagina: z.coerce.number({ error: 'Cantidad no válida' }).int().min(1).max(50).optional().default(20),
});
export type ListarNotificacionesQuery = z.infer<typeof listarNotificacionesSchema>;

// POST /api/notificaciones  → recordatorio (para mí) o aviso (para todos)
export const crearNotificacionSchema = z.object({
  titulo: z.string({ error: 'Escribe el título' }).trim().min(1, 'Escribe el título').max(80, 'Máximo 80 caracteres'),
  mensaje: z.string().trim().max(300, 'Máximo 300 caracteres').optional().default(''),
  /** Cuándo avisar (fecha y hora). Vacío = ahora. */
  fechaAviso: z.iso.datetime({ offset: true, error: 'Fecha y hora no válidas' }).nullable().optional(),
  paraTodos: z.boolean().optional().default(false),
});
export type CrearNotificacionDto = z.infer<typeof crearNotificacionSchema>;
