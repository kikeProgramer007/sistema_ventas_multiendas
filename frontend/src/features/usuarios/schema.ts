import { z } from 'zod';
import type { Usuario, UsuarioPayload } from './types';

export const claveSchema = z.string().min(6, 'Mínimo 6 caracteres').max(100, 'Máximo 100 caracteres');

const base = {
  nombre: z.string().trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
  usuario: z
    .string()
    .trim()
    .min(3, 'Mínimo 3 caracteres')
    .max(20, 'Máximo 20 caracteres')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Sin espacios: solo letras, números, punto, guion y guion bajo'),
  correo: z.union([z.literal(''), z.email('Correo no válido')]),
  esAdmin: z.boolean(),
  permisos: z.array(z.string()),
};

// Al crear se pide la contraseña (dos veces); al editar no (se cambia con "Restablecer contraseña").
export const usuarioFormSchema = z
  .object({ ...base, clave: z.string(), confirmar: z.string(), esNuevo: z.boolean() })
  .superRefine((d, ctx) => {
    if (!d.esNuevo) return;
    const clave = claveSchema.safeParse(d.clave);
    if (!clave.success) ctx.addIssue({ code: 'custom', path: ['clave'], message: clave.error.issues[0].message });
    else if (d.clave !== d.confirmar) ctx.addIssue({ code: 'custom', path: ['confirmar'], message: 'Las contraseñas no coinciden' });
  })
  .refine((d) => d.esAdmin || d.permisos.length > 0, {
    path: ['permisos'],
    message: 'Marca al menos un permiso o hazlo administrador',
  });

export type UsuarioForm = z.infer<typeof usuarioFormSchema>;
export const CAMPOS_USUARIO = ['nombre', 'usuario', 'correo', 'clave', 'permisos'] as const;

export const usuarioVacio: UsuarioForm = {
  nombre: '',
  usuario: '',
  correo: '',
  esAdmin: false,
  permisos: [],
  clave: '',
  confirmar: '',
  esNuevo: true,
};

export const usuarioAFormulario = (u: Usuario): UsuarioForm => ({
  nombre: u.nombre,
  usuario: u.usuario,
  correo: u.correo,
  esAdmin: u.esAdmin,
  permisos: u.permisos,
  clave: '',
  confirmar: '',
  esNuevo: false,
});

export function formularioAPayload(f: UsuarioForm): UsuarioPayload {
  return {
    nombre: f.nombre.trim(),
    usuario: f.usuario.trim().toLowerCase(),
    correo: f.correo.trim(),
    esAdmin: f.esAdmin,
    permisos: f.esAdmin ? [] : f.permisos,
    ...(f.esNuevo ? { clave: f.clave } : {}),
  };
}

export const claveFormSchema = z
  .object({ clave: claveSchema, confirmar: z.string() })
  .refine((d) => d.clave === d.confirmar, { path: ['confirmar'], message: 'Las contraseñas no coinciden' });
export type ClaveForm = z.infer<typeof claveFormSchema>;
