import { z } from 'zod';

export const tipoSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(50),
});

export const presentacionSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(100),
  nombreCorto: z
    .string({ error: 'Ingresa el nombre corto' })
    .trim()
    .min(1, 'Ingresa el nombre corto')
    .max(10, 'Máximo 10 caracteres'),
});

export const laboratorioSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(100),
  direccion: z.string().trim().max(200).optional().default(''),
});

export type TipoDto = z.infer<typeof tipoSchema>;
export type PresentacionDto = z.infer<typeof presentacionSchema>;
export type LaboratorioDto = z.infer<typeof laboratorioSchema>;
