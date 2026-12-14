import { z } from 'zod';
import { listadoSchema } from '../../shared/utilidades/paginacion.js';
import { formatoSchema } from '../../shared/exportacion/exportacion.types.js';
import { listaTextosSchema } from '../../shared/validaciones/listas.js';

// GET /api/usuarios?rol=administrador|usuario&permiso=ventas
export const listadoUsuariosSchema = listadoSchema.extend({
  rol: z.enum(['administrador', 'usuario'], { error: 'Rol no válido' }).optional(),
  // Con acceso a alguno de estos permisos: ?permisos=ventas,compras
  permisos: listaTextosSchema(),
});
export type ListadoUsuariosQuery = z.infer<typeof listadoUsuariosSchema>;

export const exportarUsuariosSchema = listadoUsuariosSchema.extend({ formato: formatoSchema });
export type ExportarUsuariosQuery = z.infer<typeof exportarUsuariosSchema>;

const nombreUsuario = z
  .string({ error: 'Ingresa el usuario' })
  .trim()
  .toLowerCase()
  .min(3, 'Mínimo 3 caracteres')
  .max(20, 'Máximo 20 caracteres')
  .regex(/^[a-z0-9._-]+$/, 'Solo letras, números, punto, guion y guion bajo (sin espacios)');

export const claveSchema = z
  .string({ error: 'Ingresa la contraseña' })
  .min(6, 'Mínimo 6 caracteres')
  .max(100, 'Máximo 100 caracteres');

const datosUsuario = {
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
  correo: z.union([z.literal(''), z.email('Correo no válido').max(100)]).optional().default(''),
  usuario: nombreUsuario,
  esAdmin: z.boolean().optional().default(false),
  // Claves de permiso: "productos", "nueva_venta", ... (se ignoran si es administrador)
  permisos: z.array(z.string().max(30)).max(50).optional().default([]),
};

export const crearUsuarioSchema = z.object({ ...datosUsuario, clave: claveSchema });
export const editarUsuarioSchema = z.object(datosUsuario);
export const restablecerClaveSchema = z.object({ clave: claveSchema });
export const cambiarMiClaveSchema = z.object({
  actual: z.string({ error: 'Ingresa tu contraseña actual' }).min(1, 'Ingresa tu contraseña actual'),
  nueva: claveSchema,
});

export type CrearUsuarioDto = z.infer<typeof crearUsuarioSchema>;
export type EditarUsuarioDto = z.infer<typeof editarUsuarioSchema>;
export type RestablecerClaveDto = z.infer<typeof restablecerClaveSchema>;
export type CambiarMiClaveDto = z.infer<typeof cambiarMiClaveSchema>;
