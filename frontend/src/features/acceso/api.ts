import { http } from '@/shared/api/http';

export interface EnlaceAcceso {
  farmacia: string;
  /** Dirección para entrar desde otra PC, ej: http://172.30.4.205:3000/ */
  url: string;
  nombrePc: string;
  puerto: number;
  /** false = solo funciona dentro de la red de la farmacia. */
  publico: boolean;
  /** Enlace para descargar el instalador de colaboradores (null si no está en el servidor). */
  descarga: string | null;
  instalacion: string;
}

export const accesoApi = {
  enlace: () => http<EnlaceAcceso>('/acceso/enlace'),
};
