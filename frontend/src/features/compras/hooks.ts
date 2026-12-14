import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { comprasApi, type AnularCompra, type ParametrosCompras } from './api';
import type { CompraPayload } from './types';

export const comprasKeys = {
  todas: ['compras'] as const,
  listado: (p: ParametrosCompras) => ['compras', 'listado', p] as const,
  detalle: (id: number) => ['compras', 'detalle', id] as const,
  productos: (q: string, proveedorId: number | null) => ['compras', 'productos', q, proveedorId] as const,
};

export function useCompras(params: ParametrosCompras) {
  return useQuery({ queryKey: comprasKeys.listado(params), queryFn: ({ signal }) => comprasApi.listar(params, signal), placeholderData: keepPreviousData });
}

export function useCompra(id: number) {
  return useQuery({ queryKey: comprasKeys.detalle(id), queryFn: () => comprasApi.obtener(id) });
}

export function useBuscarProductosCompra(q: string, proveedorId: number | null) {
  return useQuery({
    queryKey: comprasKeys.productos(q, proveedorId),
    queryFn: ({ signal }) => comprasApi.buscarProductos(q, proveedorId, signal),
    enabled: q.length > 0 || proveedorId !== null,
    placeholderData: keepPreviousData,
  });
}

// Una compra cambia el stock: se refrescan compras y productos.
export function useRegistrarCompra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CompraPayload) => comprasApi.registrar(datos),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: comprasKeys.todas });
      void queryClient.invalidateQueries({ queryKey: ['productos'] });
      // Si el efectivo salió de la caja, cambia el efectivo esperado y el arqueo.
      void queryClient.invalidateQueries({ queryKey: ['ventas'] });
    },
  });
}

export function useAnularCompra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: AnularCompra) => comprasApi.anular(datos),
    onSuccess: (compra) => {
      queryClient.setQueryData(comprasKeys.detalle(compra.id), compra);
      void queryClient.invalidateQueries({ queryKey: comprasKeys.todas });
      void queryClient.invalidateQueries({ queryKey: ['productos'] });
      void queryClient.invalidateQueries({ queryKey: ['ventas'] });
    },
  });
}
