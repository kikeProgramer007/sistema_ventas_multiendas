import { http } from '@/shared/api/http';
import type { ConfiguracionSonidos, EventoSonido } from '@/shared/utils/sonidos';

export interface Sonido {
  id: number;
  nombre: string;
  tipo: string;
  tamano: number;
  predeterminado: boolean;
  creadoEn: string;
  /** Eventos a los que está asignado (según la configuración guardada). */
  eventos: EventoSonido[];
}

export const sonidosApi = {
  configuracion: () => http<ConfiguracionSonidos>('/sonidos/configuracion'),
  guardarConfiguracion: (datos: ConfiguracionSonidos) => http<ConfiguracionSonidos>('/sonidos/configuracion', { method: 'PUT', body: datos }),
  listar: () => http<Sonido[]>('/sonidos'),
  subir: (nombre: string, archivo: File) => http<Sonido>('/sonidos', { method: 'POST', query: { nombre }, archivo }),
  eliminar: (id: number) => http<{ id: number }>(`/sonidos/${id}`, { method: 'DELETE' }),
};
