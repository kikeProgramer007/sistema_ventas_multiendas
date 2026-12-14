import { http } from '@/shared/api/http';

export interface Licencia {
  /** activada = con licencia · prueba = dentro de los 30 días · vencida = terminó la prueba (sistema bloqueado) */
  estado: 'activada' | 'prueba' | 'vencida';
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
