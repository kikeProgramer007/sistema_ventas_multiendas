import { http } from '@/shared/api/http';
import type { Paginado, ParametrosListado } from '@/shared/api/types';
import type { Permiso, Usuario, UsuarioPayload } from './types';

export interface ParametrosUsuarios extends ParametrosListado {
  rol?: 'administrador' | 'usuario';
  /** Varias claves separadas por coma. */
  permisos?: string;
}

export const usuariosApi = {
  listar: (params: ParametrosUsuarios, signal?: AbortSignal) =>
    http<Paginado<Usuario>>('/usuarios', { query: { ...params }, signal }),
  permisos: () => http<Permiso[]>('/usuarios/permisos'),
  crear: (datos: UsuarioPayload) => http<Usuario>('/usuarios', { method: 'POST', body: datos }),
  editar: (id: number, datos: UsuarioPayload) => http<Usuario>(`/usuarios/${id}`, { method: 'PATCH', body: datos }),
  restablecerClave: (id: number, clave: string) =>
    http<{ ok: boolean }>(`/usuarios/${id}/clave`, { method: 'PATCH', body: { clave } }),
  desactivar: (id: number) => http<{ ok: boolean }>(`/usuarios/${id}`, { method: 'DELETE' }),
};
