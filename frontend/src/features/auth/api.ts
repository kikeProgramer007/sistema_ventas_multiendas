import { http } from '@/shared/api/http';
import type { RespuestaLogin, Usuario } from './types';

export const authApi = {
  login: (usuario: string, clave: string) =>
    http<RespuestaLogin>('/auth/login', { method: 'POST', body: { usuario, clave } }),
  yo: () => http<Usuario>('/auth/me'),
  cambiarMiClave: (actual: string, nueva: string) =>
    http<{ ok: boolean; token: string }>('/auth/clave', { method: 'PATCH', body: { actual, nueva } }),
};
