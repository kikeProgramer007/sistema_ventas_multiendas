import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { actualizacionesApi } from './api';

export const versionKey = ['version-sistema'] as const;

/** Versión del servidor: se consulta cada 5 minutos y cada vez que vuelve la conexión en tiempo real. */
export function useVersionSistema(habilitado = true) {
  return useQuery({ queryKey: versionKey, queryFn: actualizacionesApi.estado, refetchInterval: 5 * 60_000, staleTime: 60_000, enabled: habilitado });
}

export function useBuscarActualizaciones() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: actualizacionesApi.revisar, onSuccess: (e) => queryClient.setQueryData(versionKey, e) });
}
