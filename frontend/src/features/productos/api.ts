import { http } from '@/shared/api/http';
import type { Paginado } from '@/shared/api/types';
import type { ParametrosProductos, Producto, ProductoPayload, ResumenProductos, VistaAjuste, LotesProducto } from './types';

export const productosApi = {
  listar: (params: ParametrosProductos, signal?: AbortSignal) =>
    http<Paginado<Producto>>('/productos', { query: { ...params }, signal }),
  resumen: () => http<ResumenProductos>('/productos/resumen'),
  /** Código de tienda correlativo sugerido para un producto nuevo (0001, 0002…). */
  siguienteCodigo: () => http<{ codigo: string }>('/productos/siguiente-codigo'),
  crear: (datos: ProductoPayload) => http<Producto>('/productos', { method: 'POST', body: datos }),
  editar: (id: number, datos: ProductoPayload) => http<Producto>(`/productos/${id}`, { method: 'PATCH', body: datos }),
  subirImagen: (id: number, archivo: Blob) => http<{ imagen: string | null }>(`/productos/${id}/imagen`, { method: 'PUT', archivo }),
  quitarImagen: (id: number) => http<{ imagen: null }>(`/productos/${id}/imagen`, { method: 'DELETE' }),
  desactivar: (id: number) => http<{ ok: boolean }>(`/productos/${id}`, { method: 'DELETE' }),
  ajustar: (id: number, cantidad: number, motivo: string) =>
    http<Producto>(`/productos/${id}/ajustes`, { method: 'POST', body: { cantidad, motivo } }),
  lotes: (id: number, signal?: AbortSignal) => http<LotesProducto>(`/productos/${id}/lotes`, { signal }),
  vistaAjuste: (id: number, cantidad: number, signal?: AbortSignal) =>
    http<VistaAjuste>(`/productos/${id}/ajustes/vista-previa`, { query: { cantidad }, signal }),
};
