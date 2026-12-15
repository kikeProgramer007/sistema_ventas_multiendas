import { http } from '@/shared/api/http';

export interface Licencia {
  /** activada = con licencia vigente · prueba = dentro de los 30 días · vencida = terminó la prueba o la suscripción (sistema bloqueado) */
  estado: 'activada' | 'prueba' | 'vencida';
  /** PERPETUA = pago único (versión instalada) · SUSCRIPCION = plan mensual · null = sin activar. */
  modalidad: 'PERPETUA' | 'SUSCRIPCION' | null;
  plan: string | null;
  /** Hasta cuándo vale la activación (null = no vence). */
  vence: string | null;
  diasParaVencer: number | null;
  /** Código de equipo de la PC servidor (para la activación sin internet). */
  equipo: string;
  empresa: string | null;
  serial: string | null;
  activadaEn: string | null;
  diasRestantes: number;
  pruebaHasta: string | null;
  /** Ej: la activación guardada es de otra computadora. */
  aviso: string | null;
  version: string;
}

export const licenciaApi = {
  estado: () => http<Licencia>('/licencia'),
  activar: (serial: string) => http<Licencia>('/licencia/activar', { method: 'POST', body: { serial } }),
  activarManual: (codigo: string) => http<Licencia>('/licencia/activar-manual', { method: 'POST', body: { codigo } }),
};
