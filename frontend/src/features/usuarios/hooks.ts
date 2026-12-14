import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ParametrosListado } from '@/shared/api/types';
import { usuariosApi, type ParametrosUsuarios } from './api';
import type { UsuarioPayload } from './types';

export const usuariosKeys = {
  todos: ['usuarios'] as const,
  listado: (params: ParametrosListado) => ['usuarios', 'listado', params] as const,
  permisos: ['usuarios', 'permisos'] as const,
};

export function useUsuarios(params: ParametrosUsuarios) {
  return useQuery({
    queryKey: usuariosKeys.listado(params),
    queryFn: ({ signal }) => usuariosApi.listar(params, signal),
    placeholderData: keepPreviousData,
  });
}

// La lista de permisos no cambia mientras el sistema está corriendo.
export const usePermisos = () =>
  useQuery({ queryKey: usuariosKeys.permisos, queryFn: usuariosApi.permisos, staleTime: Infinity });

export function useGuardarUsuario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number | null; datos: UsuarioPayload }) =>
      id === null ? usuariosApi.crear(datos) : usuariosApi.editar(id, datos),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usuariosKeys.todos }),
  });
}

export function useRestablecerClave() {
  return useMutation({ mutationFn: ({ id, clave }: { id: number; clave: string }) => usuariosApi.restablecerClave(id, clave) });
}

export function useDesactivarUsuario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => usuariosApi.desactivar(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usuariosKeys.todos }),
  });
}
