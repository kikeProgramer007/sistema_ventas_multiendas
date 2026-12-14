import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { aplicarConfiguracionSonidos, olvidarSonido, type ConfiguracionSonidos } from '@/shared/utils/sonidos';
import { sonidosApi } from './api';

export const sonidosKeys = {
  todas: ['sonidos'] as const,
  configuracion: ['sonidos', 'configuracion'] as const,
  lista: ['sonidos', 'lista'] as const,
};

export function useConfiguracionSonidos() {
  return useQuery({ queryKey: sonidosKeys.configuracion, queryFn: sonidosApi.configuracion, staleTime: 10 * 60_000 });
}

/** Lee la configuración de sonidos y la entrega al reproductor central. Va una vez en el layout. */
export function useAplicarSonidos() {
  const { data } = useConfiguracionSonidos();
  useEffect(() => {
    aplicarConfiguracionSonidos(data ?? null);
  }, [data]);
  useEffect(() => () => aplicarConfiguracionSonidos(null), []); // al cerrar sesión, silencio
}

export function useSonidos() {
  return useQuery({ queryKey: sonidosKeys.lista, queryFn: sonidosApi.listar });
}

export function useGuardarConfiguracionSonidos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: ConfiguracionSonidos) => sonidosApi.guardarConfiguracion(datos),
    onSuccess: (guardada) => {
      queryClient.setQueryData(sonidosKeys.configuracion, guardada);
      void queryClient.invalidateQueries({ queryKey: sonidosKeys.lista }); // cambian los "asignado a"
    },
  });
}

export function useSubirSonido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ nombre, archivo }: { nombre: string; archivo: File }) => sonidosApi.subir(nombre, archivo),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sonidosKeys.lista }),
  });
}

export function useEliminarSonido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => sonidosApi.eliminar(id),
    onSuccess: ({ id }) => {
      olvidarSonido(id);
      void queryClient.invalidateQueries({ queryKey: sonidosKeys.lista });
    },
  });
}

export type { ConfiguracionSonidos };
