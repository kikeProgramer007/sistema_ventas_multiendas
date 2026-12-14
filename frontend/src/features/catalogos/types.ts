// Campos comunes de todos los catálogos.
export interface RegistroCatalogo {
  id: number;
  nombre: string;
  /** Cantidad de productos activos que usan este registro (no aplica a servicios). */
  productos?: number;
}

export type Tipo = RegistroCatalogo;

export interface Presentacion extends RegistroCatalogo {
  nombreCorto: string;
}

export interface Laboratorio extends RegistroCatalogo {
  direccion: string;
}

export interface TipoPayload {
  nombre: string;
}
export interface PresentacionPayload {
  nombre: string;
  nombreCorto: string;
}
export interface LaboratorioPayload {
  nombre: string;
  direccion: string;
}
