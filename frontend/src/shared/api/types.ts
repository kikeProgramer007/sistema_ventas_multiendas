// Respuesta paginada estándar del backend.
export interface Paginado<T> {
  datos: T[];
  total: number;
  pagina: number;
  porPagina: number;
  paginas: number;
}

export type Direccion = 'asc' | 'desc';

/** Columna y dirección por la que se ordena una tabla. */
export interface Orden {
  campo: string;
  dir: Direccion;
}

export interface ParametrosListado {
  q: string;
  pagina: number;
  porPagina: number;
  /** Columna de orden (el backend acepta solo las suyas). */
  orden?: string;
  dir?: Direccion;
}
