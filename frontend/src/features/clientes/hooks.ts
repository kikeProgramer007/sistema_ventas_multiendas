import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ParametrosListado } from '@/shared/api/types';
import { clientesApi, type ParametrosClientes } from './api';
import type { ClientePayload } from './types';

export const clientesKeys = {
  todos: ['clientes'] as const,
  listado: (params: ParametrosListado) => ['clientes', 'listado', params] as const,
};

export function useClientes(params: ParametrosClientes) {
  return useQuery({
    queryKey: clientesKeys.listado(params),
    queryFn: ({ signal }) => clientesApi.listar(params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useGuardarCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number | null; datos: ClientePayload }) =>
      id === null ? clientesApi.crear(datos) : clientesApi.editar(id, datos),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: clientesKeys.todos }),
  });
}

export function useDesactivarCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => clientesApi.desactivar(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: clientesKeys.todos }),
  });
}
