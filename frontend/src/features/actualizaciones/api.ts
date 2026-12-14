import { http } from '@/shared/api/http';

export interface VersionNueva {
  version: string;
  notas: string;
  obligatoria: boolean;
  publicadaEn: string | null;
  tamano: number;
  descarga: string;
}

export interface EstadoVersion {
  /** Versión instalada en la PC servidor. */
  actual: string;
  /** Versión más nueva disponible en Bitsys (null = está al día o no se pudo consultar). */
  nueva: VersionNueva | null;
  revisadoEn: string | null;
}

export const actualizacionesApi = {
  estado: () => http<EstadoVersion>('/sistema/version'),
  revisar: () => http<EstadoVersion>('/sistema/version/revisar', { method: 'POST' }),
};
