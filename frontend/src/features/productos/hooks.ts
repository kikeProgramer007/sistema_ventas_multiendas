import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { productosApi } from './api';
import type { ParametrosProductos, ProductoPayload } from './types';

export const productosKeys = {
  todos: ['productos'] as const,
  listado: (params: ParametrosProductos) => ['productos', 'listado', params] as const,
  resumen: ['productos', 'resumen'] as const,
};

export function useProductos(params: ParametrosProductos) {
  return useQuery({
    queryKey: productosKeys.listado(params),
    queryFn: ({ signal }) => productosApi.listar(params, signal),
    placeholderData: keepPreviousData, // mantiene la tabla mientras carga la página siguiente
  });
}

// Contadores de los indicadores (total, agotados, stock bajo, por vencer, vencidos).
export function useResumenProductos(habilitado = true) {
  return useQuery({ queryKey: productosKeys.resumen, queryFn: productosApi.resumen, enabled: habilitado });
}

// Guardar, desactivar y ajustar refrescan todo lo de productos.
export function useGuardarProducto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number | null; datos: ProductoPayload }) =>
      id === null ? productosApi.crear(datos) : productosApi.editar(id, datos),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productosKeys.todos }),
  });
}

export function useDesactivarProducto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => productosApi.desactivar(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productosKeys.todos }),
  });
}

export function useAjustarStock(productoId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ cantidad, motivo }: { cantidad: number; motivo: string }) => productosApi.ajustar(productoId, cantidad, motivo),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productosKeys.todos }),
  });
}

/** Qué lotes cambiarían con la corrección (no guarda nada). Solo consulta cuando hay diferencia. */
export function useVistaAjuste(productoId: number, cantidad: number) {
  return useQuery({
    queryKey: [...productosKeys.todos, 'vista-ajuste', productoId, cantidad] as const,
    queryFn: ({ signal }) => productosApi.vistaAjuste(productoId, cantidad, signal),
    enabled: cantidad !== 0,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

/** Lotes con stock del producto (ficha "Ver"). */
export function useLotesProducto(productoId: number) {
  return useQuery({
    queryKey: [...productosKeys.todos, 'lotes', productoId] as const,
    queryFn: ({ signal }) => productosApi.lotes(productoId, signal),
  });
}
