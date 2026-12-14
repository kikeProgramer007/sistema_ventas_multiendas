import { z } from 'zod';

export const configuracionSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre de la farmacia').max(100, 'Máximo 100 caracteres'),
  telefono: z.string().trim().max(30, 'Máximo 30 caracteres').regex(/^[0-9+\-\s()]*$/, 'Solo números, espacios y + - ( )').optional().default(''),
  email: z.union([z.literal(''), z.email('Correo no válido').max(100)]).optional().default(''),
  direccion: z.string().trim().max(200, 'Máximo 200 caracteres').optional().default(''),
  diasPorVencer: z.coerce
    .number({ error: 'Ingresa los días' })
    .int('Debe ser un número entero')
    .min(1, 'Mínimo 1 día')
    .max(365, 'Máximo 365 días')
    .optional()
    .default(60),
  // Caja abierta de un día anterior: solo avisar, o no dejar vender hasta cerrarla.
  cajaDiaAnterior: z.enum(['avisar', 'bloquear'], { error: 'Elige qué hacer con la caja de un día anterior' }).optional().default('avisar'),
  horasAvisoCaja: z.coerce
    .number({ error: 'Ingresa las horas' })
    .int('Debe ser un número entero')
    .min(1, 'Mínimo 1 hora')
    .max(72, 'Máximo 72 horas')
    .optional()
    .default(12),
  // true = en cada compra aparece el switch "Descontar de caja" (el efectivo sale de la caja de quien la registra).
  comprasDescuentanCaja: z.boolean({ error: 'Valor no válido' }).optional().default(false),
  // Hasta 3 líneas cortas al final del ticket. Vacío = el ticket no lleva pie.
  pieTicket: z
    .string()
    .trim()
    .max(200, 'Máximo 200 caracteres')
    .refine((v) => v.split('\n').length <= 3, 'Máximo 3 líneas')
    .optional()
    .default(''),
});
export type ConfiguracionDto = z.infer<typeof configuracionSchema>;
