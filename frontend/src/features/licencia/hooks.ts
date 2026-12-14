import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LICENCIA_VENCIDA } from '@/shared/api/http';
import { licenciaApi, type Licencia } from './api';

export const licenciaKey = ['licencia'] as const;

/** Estado de la licencia. Se vuelve a leer cada 30 min y apenas el servidor avisa que terminó la prueba. */
export function useLicencia(habilitado = true) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const alVencer = () => void queryClient.invalidateQueries({ queryKey: licenciaKey });
    window.addEventListener(LICENCIA_VENCIDA, alVencer);
    return () => window.removeEventListener(LICENCIA_VENCIDA, alVencer);
  }, [queryClient]);
  return useQuery({ queryKey: licenciaKey, queryFn: licenciaApi.estado, staleTime: 5 * 60_000, refetchInterval: 30 * 60_000, enabled: habilitado });
}

function useAlActivar() {
  const queryClient = useQueryClient();
  return (l: Licencia) => {
    queryClient.setQueryData(licenciaKey, l);
    // Si estaba bloqueado, las pantallas vuelven a cargar sus datos.
    void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'licencia' });
  };
}

export function useActivarLicencia() {
  return useMutation({ mutationFn: licenciaApi.activar, onSuccess: useAlActivar() });
}

export function useActivarManual() {
  return useMutation({ mutationFn: licenciaApi.activarManual, onSuccess: useAlActivar() });
}
