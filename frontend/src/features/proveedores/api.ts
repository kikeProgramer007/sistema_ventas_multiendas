import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import type { ApiCatalogo } from '@/features/catalogos/api';

export interface Proveedor {
  id: number;
  nombre: string;
  nit: string;
  telefono: string;
  direccion: string;
  /** Compras vigentes registradas con este proveedor. */
  compras: number;
}

export interface ProveedorPayload {
  nombre: string;
  nit: string;
  telefono: string;
  direccion: string;
}

export const proveedoresKeys = { todos: ['proveedores'] as const };

export const proveedoresApi: ApiCatalogo<Proveedor, ProveedorPayload> = {
  listar: () => http<Proveedor[]>('/proveedores'),
  crear: (datos) => http<Proveedor>('/proveedores', { method: 'POST', body: datos }),
  editar: (id, datos) => http<Proveedor>(`/proveedores/${id}`, { method: 'PATCH', body: datos }),
  desactivar: (id) => http<{ ok: boolean }>(`/proveedores/${id}`, { method: 'DELETE' }),
};

export function useProveedores() {
  return useQuery({ queryKey: proveedoresKeys.todos, queryFn: proveedoresApi.listar, staleTime: 5 * 60_000 });
}
