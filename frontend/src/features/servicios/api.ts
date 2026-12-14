import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export interface Servicio {
  id: number;
  nombre: string;
  precio: string;
  precioCentavos: number;
  /** Ícono de FontAwesome (sin "fa-") */
  icono: string;
  /** Unidades vendidas en los últimos 30 días (la lista viene ordenada por esto). */
  vendidosMes: number;
}

export interface ServicioPayload {
  nombre: string;
  precio: string;
  icono: string;
}

export const serviciosKeys = { todos: ['servicios'] as const };

/** Lista de servicios activos (la usa la caja). */
export function useServicios() {
  return useQuery({ queryKey: serviciosKeys.todos, queryFn: () => http<Servicio[]>('/servicios'), staleTime: 60_000 });
}
