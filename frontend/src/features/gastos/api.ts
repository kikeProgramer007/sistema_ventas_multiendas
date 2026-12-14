import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import type { Paginado, ParametrosListado } from '@/shared/api/types';

export type MetodoGasto = 'efectivo' | 'qr' | 'mixto';
export const NOMBRE_METODO: Record<MetodoGasto, string> = { efectivo: 'Efectivo (caja)', qr: 'QR', mixto: 'Mixto' };

export interface Gasto {
  id: number;
  fecha: string;
  turnoId: number | null;
  categoria: { id: number; nombre: string };
  descripcion: string;
  monto: string;
  metodo: MetodoGasto;
  /** Partes del pago (en mixto, las dos) */
  montoEfectivo: string;
  montoQr: string;
  usuario: { id: number; nombre: string };
  /** Pagado con efectivo de una caja (restó del efectivo esperado). */
  deCaja: boolean;
  anulado: boolean;
  anuladoEn: string | null;
  anuladoPor: string | null;
  motivoAnulacion: string | null;
}

export interface CategoriaGasto {
  id: number;
  nombre: string;
  /** Gastos válidos de esta categoría. */
  gastos?: number;
}

export interface ParametrosGastos extends ParametrosListado {
  estado?: 'todos' | 'validos' | 'anulados';
  /** Varios: separados por coma. */
  categoriaIds?: string;
  metodos?: string;
  usuarioIds?: string;
  turnoId?: number;
  desde?: string;
  hasta?: string;
}

export interface NuevoGasto {
  categoriaId: number;
  descripcion: string;
  monto: string;
  metodo: MetodoGasto;
  /** Solo en mixto: la parte por QR (el resto es efectivo) */
  montoQr?: string;
}

export type ListadoGastos = Paginado<Gasto> & { totalGastado: string; gastosValidos: number; porMetodo: { efectivo: string; qr: string } };

export const gastosApi = {
  listar: (params: ParametrosGastos, signal?: AbortSignal) => http<ListadoGastos>('/gastos', { query: { ...params }, signal }),
  obtener: (id: number) => http<Gasto>(`/gastos/${id}`),
  registrar: (datos: NuevoGasto) => http<Gasto>('/gastos', { method: 'POST', body: datos }),
  anular: ({ id, ...body }: { id: number; tipo: string; descripcion: string }) => http<Gasto>(`/gastos/${id}/anular`, { method: 'POST', body }),
  usuarios: () => http<{ id: number; nombre: string }[]>('/gastos/usuarios'),
  categorias: () => http<CategoriaGasto[]>('/categorias-gasto'),
};

export const gastosKeys = {
  todos: ['gastos'] as const,
  listado: (p: ParametrosGastos) => ['gastos', 'listado', p] as const,
  categorias: ['gastos', 'categorias'] as const,
};

export function useGastos(params: ParametrosGastos, enabled = true) {
  return useQuery({ queryKey: gastosKeys.listado(params), queryFn: ({ signal }) => gastosApi.listar(params, signal), enabled });
}

export function useCategoriasGasto() {
  return useQuery({ queryKey: gastosKeys.categorias, queryFn: gastosApi.categorias, staleTime: 5 * 60_000 });
}

/** Al registrar o anular: se recargan los gastos y la caja (el efectivo esperado cambia). */
function useRecargar() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: gastosKeys.todos });
    void qc.invalidateQueries({ queryKey: ['ventas'] });
  };
}

export function useRegistrarGasto() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: gastosApi.registrar, onSuccess: recargar });
}

export function useAnularGasto() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: gastosApi.anular, onSuccess: recargar });
}
