import { http } from '@/shared/api/http';

export interface Configuracion {
  nombre: string;
  telefono: string;
  email: string;
  direccion: string;
  /** Días de anticipación para avisar que un lote vence. */
  diasPorVencer: number;
  /** Texto al final del ticket (vacío = sin pie). */
  pieTicket: string;
  /** Caja abierta de un día anterior: solo avisar o no dejar vender hasta cerrarla. */
  cajaDiaAnterior: 'avisar' | 'bloquear';
  /** Avisar al administrador cuando una caja lleva abierta más de estas horas. */
  horasAvisoCaja: number;
  /** true = las compras pagadas en efectivo salen de la caja abierta de quien las registra. */
  comprasDescuentanCaja: boolean;
  /** URL del logo de la empresa (null si no tiene). */
  logo: string | null;
}

export type DatosConfiguracion = Omit<Configuracion, 'logo'>;

/** Lo que se ve antes de iniciar sesión. */
export interface Marca {
  nombre: string;
  logo: string | null;
}

export const configuracionApi = {
  obtener: () => http<Configuracion>('/configuracion'),
  guardar: (datos: DatosConfiguracion) => http<Configuracion>('/configuracion', { method: 'PUT', body: datos }),
  marca: () => http<Marca>('/configuracion/marca'),
  subirLogo: (archivo: Blob) => http<Configuracion>('/configuracion/logo', { method: 'PUT', archivo }),
  quitarLogo: () => http<Configuracion>('/configuracion/logo', { method: 'DELETE' }),
};
