import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http, httpArchivo } from '@/shared/api/http';

// Turno de caja del vendedor: se abre con el fondo de cambio y se cierra contando el efectivo.
export interface TurnoCaja {
  id: number;
  usuario: { id: number; nombre: string };
  abiertaEn: string;
  cerradaEn: string | null;
  abierta: boolean;
  /** Sigue abierta desde un día anterior (se debía cerrar ese día). */
  deDiaAnterior?: boolean;
  fondoInicialTotal: string;
  montoInicial: string;
  /** Saldo de la cuenta QR al abrir (referencia) */
  montoInicialQr: string;
  ventas: number;
  total: string;
  efectivo: string;
  qr: string;
  anuladas: { cantidad: number; total: string };
  /** Gastos pagados con efectivo de esta caja */
  gastos: { cantidad: number; total: string };
  /** Otros ingresos recibidos en efectivo en esta caja */
  otrosIngresos: { cantidad: number; total: string };
  /** Compras pagadas desde esta caja: total = efectivo del cajón; qr = de la cuenta QR */
  compras: { cantidad: number; total: string; qr: string };
  /** Cuenta QR (referencia): saldo al abrir, entradas, salidas y lo que debería haber */
  cuentaQr: { inicial: string; ventas: string; otrosIngresos: string; gastos: string; compras: string; esperado: string };
  /** Fondo + efectivo cobrado + otros ingresos en efectivo − gastos y compras en efectivo */
  esperado: string;
  esperadoTotal: string;
  contado: string | null;
  diferencia: string | null;
  observacion: string;
}

// Sin caja abierta el backend responde vacío.
const oNulo = (t: TurnoCaja | null | undefined | Record<string, never>) => (t && 'id' in t ? (t as TurnoCaja) : null);

export const turnosApi = {
  actual: () => http<TurnoCaja | null>('/caja/turno').then(oNulo),
  abrir: ({ montoInicial, montoInicialQr }: { montoInicial: string; montoInicialQr: string }) =>
    http<TurnoCaja>('/caja/turno/abrir', { method: 'POST', body: { montoInicial, montoInicialQr } }),
  cerrar: (contado: string, observacion: string) => http<TurnoCaja>('/caja/turno/cerrar', { method: 'POST', body: { contado, observacion } }),
  delDia: (fecha: string) => http<TurnoCaja[]>(`/caja/turnos?fecha=${fecha}`),
  pdf: (id: number) => httpArchivo(`/caja/turnos/${id}/pdf`),
  /** Ticket de 80 mm: estado actual (caja abierta) o comprobante de cierre. */
  ticket: (id: number) => httpArchivo(`/caja/turnos/${id}/ticket`),
};

// Bajo ['ventas', ...]: se actualiza solo cuando se vende o se anula.
export const turnoKeys = { actual: ['ventas', 'turno', 'actual'] as const, dia: (f: string) => ['ventas', 'turno', 'dia', f] as const };

export function useTurnoActual(habilitado = true) {
  return useQuery({ queryKey: turnoKeys.actual, queryFn: turnosApi.actual, enabled: habilitado });
}

export function useTurnosDelDia(fecha: string, habilitado: boolean) {
  return useQuery({ queryKey: turnoKeys.dia(fecha), queryFn: () => turnosApi.delDia(fecha), enabled: habilitado });
}

export function useAbrirCaja() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: turnosApi.abrir,
    onSuccess: (t) => {
      qc.setQueryData(turnoKeys.actual, t);
      // Arqueo y "Aperturas y cierres" muestran la caja recién abierta
      void qc.invalidateQueries({ queryKey: ['ventas'], predicate: (q) => q.queryKey[2] !== 'actual' });
    },
  });
}

export function useCerrarCaja() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ contado, observacion }: { contado: string; observacion: string }) => turnosApi.cerrar(contado, observacion),
    onSuccess: () => {
      qc.setQueryData(turnoKeys.actual, null);
      void qc.invalidateQueries({ queryKey: ['ventas'] });
    },
  });
}
