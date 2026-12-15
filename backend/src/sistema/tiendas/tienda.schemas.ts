import { z } from 'zod';
import { CODIGOS_RUBRO } from '../../rubros/index.js';
const texto = z.string().trim().min(1).max(100);
export const registro = z.object({
  nombre: texto,
  usuario: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_.-]{3,30}$/),
  clave: z.string().min(8).max(64),
  rubro: z.enum(CODIGOS_RUBRO),
  tienda: texto,
  direccion: texto,
  telefono: z
    .string()
    .trim()
    .max(20)
    .regex(/^[0-9+\-\s()]*$/),
  nit: z.string().trim().max(25),
});
export { opciones, type OpcionesTienda } from '../funcionalidades/opciones.schemas.js';
export type RegistroTienda = z.infer<typeof registro>;
