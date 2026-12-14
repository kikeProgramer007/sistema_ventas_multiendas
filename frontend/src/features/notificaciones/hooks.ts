import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificacionesApi, type EstadoLista, type NuevaNotificacion } from './api';

export const notificacionesKeys = {
  todas: ['notificaciones'] as const,
  lista: (estado: EstadoLista, pagina: number, porPagina: number) => ['notificaciones', 'lista', estado, pagina, porPagina] as const,
  programadas: ['notificaciones', 'programadas'] as const,
};

/** Se actualiza sola en tiempo real (el canal en vivo invalida "notificaciones"). */
export function useNotificaciones(estado: EstadoLista, pagina = 1, porPagina = 20) {
  return useQuery({
    queryKey: notificacionesKeys.lista(estado, pagina, porPagina),
    queryFn: () => notificacionesApi.listar(estado, pagina, porPagina),
    placeholderData: keepPreviousData,
    // Respaldo por si el canal en vivo estuvo caído (ej: la PC estuvo suspendida).
    refetchInterval: 5 * 60_000,
  });
}

export function useProgramadas() {
  return useQuery({ queryKey: notificacionesKeys.programadas, queryFn: notificacionesApi.programadas });
}

function useInvalidar() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: notificacionesKeys.todas });
}

export function useCrearNotificacion() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: (datos: NuevaNotificacion) => notificacionesApi.crear(datos), onSuccess: invalidar });
}

export function useMarcarLeida() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: (id: number) => notificacionesApi.marcarLeida(id), onSuccess: invalidar });
}

export function useMarcarTodas() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: () => notificacionesApi.marcarTodas(), onSuccess: invalidar });
}

export function useEliminarNotificacion() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: (id: number) => notificacionesApi.eliminar(id), onSuccess: invalidar });
}
