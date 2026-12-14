import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ventasApi, type AnularVenta, type ParametrosVentas } from './api';
import type { VentaPayload } from './types';

export const ventasKeys = {
  todas: ['ventas'] as const,
  productos: (q: string) => ['ventas', 'buscar', 'productos', q] as const,
  clientes: (q: string) => ['ventas', 'buscar', 'clientes', q] as const,
  listado: (p: ParametrosVentas) => ['ventas', 'listado', p] as const,
  detalle: (id: number) => ['ventas', 'detalle', id] as const,
};

export function useBuscarProductosVenta(q: string) {
  return useQuery({
    queryKey: ventasKeys.productos(q),
    queryFn: ({ signal }) => ventasApi.buscarProductos(q, signal),
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 5_000,
  });
}

export function useBuscarClientesVenta(q: string, habilitado: boolean) {
  return useQuery({
    queryKey: ventasKeys.clientes(q),
    queryFn: ({ signal }) => ventasApi.buscarClientes(q, signal),
    enabled: habilitado,
    placeholderData: keepPreviousData,
  });
}

export function useRegistrarVenta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: VentaPayload) => ventasApi.registrar(datos),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['productos'] });
      void queryClient.invalidateQueries({ queryKey: ventasKeys.todas });
    },
  });
}

export function useAnularVenta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: AnularVenta) => ventasApi.anular(datos),
    onSuccess: (venta) => {
      queryClient.setQueryData(ventasKeys.detalle(venta.id), venta);
      void queryClient.invalidateQueries({ queryKey: ['productos'] });
      void queryClient.invalidateQueries({ queryKey: ventasKeys.todas });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

export function useVentas(params: ParametrosVentas) {
  return useQuery({
    queryKey: ventasKeys.listado(params),
    queryFn: ({ signal }) => ventasApi.listar(params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useVenta(id: number | null) {
  return useQuery({ queryKey: ventasKeys.detalle(id ?? 0), queryFn: () => ventasApi.obtener(id!), enabled: id !== null });
}
