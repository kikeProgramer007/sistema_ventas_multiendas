import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { configuracionApi, type Configuracion, type DatosConfiguracion } from './api';

export const configuracionKey = ['configuracion'] as const;
export const marcaKey = ['marca'] as const;

/** Datos de la farmacia (nombre y logo en la barra superior, ticket). Cambian muy poco. */
export function useConfiguracion(habilitado = true) {
  return useQuery({ queryKey: configuracionKey, queryFn: configuracionApi.obtener, staleTime: 10 * 60_000, enabled: habilitado });
}

/** Nombre y logo para la pantalla de ingreso (no requiere sesión). */
export function useMarca() {
  return useQuery({ queryKey: marcaKey, queryFn: configuracionApi.marca, staleTime: 10 * 60_000, retry: false });
}

function useAlGuardar() {
  const queryClient = useQueryClient();
  return (guardada: Configuracion) => {
    queryClient.setQueryData(configuracionKey, guardada);
    queryClient.setQueryData(marcaKey, { nombre: guardada.nombre, logo: guardada.logo });
  };
}

export function useGuardarConfiguracion() {
  const queryClient = useQueryClient();
  const alGuardar = useAlGuardar();
  return useMutation({
    mutationFn: (datos: DatosConfiguracion) => configuracionApi.guardar(datos),
    onSuccess: (guardada) => {
      alGuardar(guardada);
      // Los días de aviso cambian las alertas de vencimiento.
      void queryClient.invalidateQueries({ queryKey: ['productos'] });
      void queryClient.invalidateQueries({ queryKey: ['ventas', 'buscar'] });
    },
  });
}

export function useLogo() {
  const alGuardar = useAlGuardar();
  const subir = useMutation({ mutationFn: configuracionApi.subirLogo, onSuccess: alGuardar });
  const quitar = useMutation({ mutationFn: configuracionApi.quitarLogo, onSuccess: alGuardar });
  return { subir, quitar, ocupado: subir.isPending || quitar.isPending };
}
