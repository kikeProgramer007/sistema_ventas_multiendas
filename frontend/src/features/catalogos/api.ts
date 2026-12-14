import { http } from '@/shared/api/http';
import type {
  Laboratorio,
  LaboratorioPayload,
  Presentacion,
  PresentacionPayload,
  Tipo,
  TipoPayload,
} from './types';

// Los tres catálogos exponen la misma API REST; solo cambia la ruta.
export interface ApiCatalogo<T, P> {
  listar: () => Promise<T[]>;
  crear: (datos: P) => Promise<T>;
  editar: (id: number, datos: P) => Promise<T>;
  desactivar: (id: number) => Promise<{ ok: boolean }>;
}

function crearApiCatalogo<T, P>(ruta: string): ApiCatalogo<T, P> {
  return {
    listar: () => http<T[]>(ruta),
    crear: (datos) => http<T>(ruta, { method: 'POST', body: datos }),
    editar: (id, datos) => http<T>(`${ruta}/${id}`, { method: 'PATCH', body: datos }),
    desactivar: (id) => http<{ ok: boolean }>(`${ruta}/${id}`, { method: 'DELETE' }),
  };
}

export const tiposApi = crearApiCatalogo<Tipo, TipoPayload>('/tipos');
export const presentacionesApi = crearApiCatalogo<Presentacion, PresentacionPayload>('/presentaciones');
export const laboratoriosApi = crearApiCatalogo<Laboratorio, LaboratorioPayload>('/laboratorios');
