import { z } from 'zod';
import type { Cliente, ClientePayload } from './types';

export const clienteFormSchema = z.object({
  nombre: z.string().trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
  telefono: z
    .string()
    .trim()
    .max(20, 'Máximo 20 caracteres')
    .regex(/^[0-9+\-\s()]*$/, 'Solo números, espacios y + - ( )'),
  direccion: z.string().trim().max(200, 'Máximo 200 caracteres'),
});

export type ClienteForm = z.infer<typeof clienteFormSchema>;
export const CAMPOS_CLIENTE = ['nombre', 'telefono', 'direccion'] as const;
export const clienteVacio: ClienteForm = { nombre: '', telefono: '', direccion: '' };

export const clienteAFormulario = (c: Cliente): ClienteForm => ({
  nombre: c.nombre,
  telefono: c.telefono,
  direccion: c.direccion,
});

export const formularioAPayload = (f: ClienteForm): ClientePayload => ({ ...f });
