import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { laboratoriosApi, presentacionesApi, tiposApi, type ApiCatalogo } from './api';

// Los catálogos cambian poco: se guardan en caché 5 minutos.
const CINCO_MINUTOS = 5 * 60 * 1000;

export const catalogosKeys = {
  tipos: ['catalogos', 'tipos'] as const,
  presentaciones: ['catalogos', 'presentaciones'] as const,
  laboratorios: ['catalogos', 'laboratorios'] as const,
};

// Usados por los <select> del formulario de productos.
export const useTipos = () =>
  useQuery({ queryKey: catalogosKeys.tipos, queryFn: tiposApi.listar, staleTime: CINCO_MINUTOS });
export const usePresentaciones = () =>
  useQuery({ queryKey: catalogosKeys.presentaciones, queryFn: presentacionesApi.listar, staleTime: CINCO_MINUTOS });
export const useLaboratorios = () =>
  useQuery({ queryKey: catalogosKeys.laboratorios, queryFn: laboratoriosApi.listar, staleTime: CINCO_MINUTOS });

// Listado + guardar + desactivar de cualquier catálogo (lo usa CatalogoPage).
export function useCrudCatalogo<T, P>(queryKey: readonly unknown[], api: ApiCatalogo<T, P>) {
  const queryClient = useQueryClient();
  const refrescar = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      // Los productos muestran el nombre del tipo/presentación/laboratorio.
      queryClient.invalidateQueries({ queryKey: ['productos'] }),
    ]);

  const listado = useQuery({ queryKey, queryFn: api.listar, staleTime: CINCO_MINUTOS });

  const guardar = useMutation({
    mutationFn: ({ id, datos }: { id: number | null; datos: P }) =>
      id === null ? api.crear(datos) : api.editar(id, datos),
    onSuccess: refrescar,
  });

  const desactivar = useMutation({ mutationFn: (id: number) => api.desactivar(id), onSuccess: refrescar });

  return { listado, guardar, desactivar };
}
