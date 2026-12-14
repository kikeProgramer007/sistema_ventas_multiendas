import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import type { Paginado, ParametrosListado } from '@/shared/api/types';

export type MetodoIngreso = 'efectivo' | 'qr' | 'mixto';
export const NOMBRE_METODO: Record<MetodoIngreso, string> = { efectivo: 'Efectivo (a la caja)', qr: 'QR', mixto: 'Mixto' };

export interface Ingreso {
  id: number;
  fecha: string;
  turnoId: number | null;
  categoria: { id: number; nombre: string };
  descripcion: string;
  monto: string;
  metodo: MetodoIngreso;
  /** Partes del pago (en mixto, las dos) */
  montoEfectivo: string;
  montoQr: string;
  usuario: { id: number; nombre: string };
  /** Recibido en efectivo en una caja (sumó al efectivo esperado). */
  aCaja: boolean;
  anulado: boolean;
  anuladoEn: string | null;
  anuladoPor: string | null;
  motivoAnulacion: string | null;
}

export interface CategoriaIngreso {
  id: number;
  nombre: string;
  /** Ingresos válidos de esta categoría. */
  ingresos?: number;
}

export interface ParametrosIngresos extends ParametrosListado {
  estado?: 'todos' | 'validos' | 'anulados';
  /** Varios: separados por coma. */
  categoriaIds?: string;
  metodos?: string;
  usuarioIds?: string;
  turnoId?: number;
  desde?: string;
  hasta?: string;
}

export interface NuevoIngreso {
  categoriaId: number;
  descripcion: string;
  monto: string;
  metodo: MetodoIngreso;
  /** Solo en mixto: la parte por QR (el resto es efectivo) */
  montoQr?: string;
}

export type ListadoIngresos = Paginado<Ingreso> & { totalIngresado: string; ingresosValidos: number; porMetodo: { efectivo: string; qr: string } };

export const ingresosApi = {
  listar: (params: ParametrosIngresos, signal?: AbortSignal) => http<ListadoIngresos>('/ingresos', { query: { ...params }, signal }),
  obtener: (id: number) => http<Ingreso>(`/ingresos/${id}`),
  registrar: (datos: NuevoIngreso) => http<Ingreso>('/ingresos', { method: 'POST', body: datos }),
  anular: ({ id, ...body }: { id: number; tipo: string; descripcion: string }) => http<Ingreso>(`/ingresos/${id}/anular`, { method: 'POST', body }),
  usuarios: () => http<{ id: number; nombre: string }[]>('/ingresos/usuarios'),
  categorias: () => http<CategoriaIngreso[]>('/categorias-ingreso'),
  crearCategoria: (datos: { nombre: string }) => http<CategoriaIngreso>('/categorias-ingreso', { method: 'POST', body: datos }),
};

export const ingresosKeys = {
  todos: ['ingresos'] as const,
  listado: (p: ParametrosIngresos) => ['ingresos', 'listado', p] as const,
  categorias: ['ingresos', 'categorias'] as const,
};

export function useIngresos(params: ParametrosIngresos, enabled = true) {
  return useQuery({ queryKey: ingresosKeys.listado(params), queryFn: ({ signal }) => ingresosApi.listar(params, signal), enabled });
}

export function useCategoriasIngreso() {
  return useQuery({ queryKey: ingresosKeys.categorias, queryFn: ingresosApi.categorias, staleTime: 5 * 60_000 });
}

/** Al registrar o anular: se recargan los ingresos y la caja (el efectivo esperado cambia). */
function useRecargar() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ingresosKeys.todos });
    void qc.invalidateQueries({ queryKey: ['ventas'] });
  };
}

export function useRegistrarIngreso() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: ingresosApi.registrar, onSuccess: recargar });
}

export function useAnularIngreso() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: ingresosApi.anular, onSuccess: recargar });
}
