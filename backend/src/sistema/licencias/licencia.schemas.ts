import { z } from 'zod';

export const activarSchema = z.object({
  serial: z.string().trim().min(10, 'Escribe el serial completo (ej: FARM-XXXXX-XXXXX-XXXXX)').max(40),
});
export type ActivarDto = z.infer<typeof activarSchema>;

export const activarManualSchema = z.object({
  codigo: z.string().trim().min(40, 'Pega el código de activación completo').max(4000),
});
export type ActivarManualDto = z.infer<typeof activarManualSchema>;
