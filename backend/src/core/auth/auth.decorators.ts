import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { UsuarioSesion } from './auth.types.js';

export const ES_PUBLICO = 'esPublico';
export const PERMISO_REQUERIDO = 'permisoRequerido';

/** La ruta no necesita sesión (ej: login). */
export const Publico = () => SetMetadata(ES_PUBLICO, true);

/**
 * La ruta exige un permiso, ej: @RequierePermiso('productos').
 * Con varios, basta tener uno: @RequierePermiso('ventas', 'nueva_venta'). El admin siempre pasa.
 */
export const RequierePermiso = (...claves: string[]) => SetMetadata(PERMISO_REQUERIDO, claves);

/** Inyecta el usuario de la sesión en el controlador. */
export const UsuarioActual = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UsuarioSesion =>
    ctx.switchToHttp().getRequest().user,
);
