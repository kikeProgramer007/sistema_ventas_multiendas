import { http } from '@/shared/api/http';
import type { Paginado, ParametrosListado } from '@/shared/api/types';
import type { Compra, CompraPayload, CompraResumen, ProductoCompra } from './types';

export interface ParametrosCompras extends ParametrosListado {
  desde?: string;
  hasta?: string;
  estado?: 'todas' | 'validas' | 'anuladas';
  /** Varios: se envían separados por coma. */
  proveedorIds?: string;
  usuarioIds?: string;
}

export const comprasApi = {
  buscarProductos: (q: string, proveedorId: number | null, signal?: AbortSignal) =>
    http<ProductoCompra[]>('/compras/productos', { query: { q, proveedorId: proveedorId ?? undefined }, signal }),
  listar: (params: ParametrosCompras, signal?: AbortSignal) =>
    http<Paginado<CompraResumen> & { totalComprado: string }>('/compras', { query: { ...params }, signal }),
  obtener: (id: number) => http<Compra>(`/compras/${id}`),
  usuarios: () => http<{ id: number; nombre: string }[]>('/compras/usuarios'),
  registrar: (datos: CompraPayload) => http<Compra>('/compras', { method: 'POST', body: datos }),
  anular: ({ id, ...body }: AnularCompra) => http<Compra>(`/compras/${id}/anular`, { method: 'POST', body }),
};

export interface AnularCompra {
  id: number;
  tipo: string;
  descripcion: string;
}
