export interface Cliente {
  id: number;
  nombre: string;
  telefono: string;
  direccion: string;
  /** Compras de este cliente (en el período elegido, si hay uno). */
  ventas: number;
  /** Total comprado en Bs (en el período elegido, si hay uno). */
  totalComprado: string;
  /** "Público general": se usa en ventas sin cliente y no se puede eliminar. */
  esGeneral: boolean;
}

export interface ClientePayload {
  nombre: string;
  telefono: string;
  direccion: string;
}
