export interface Usuario {
  id: number;
  nombre: string;
  correo: string;
  usuario: string;
  esAdmin: boolean;
  creadoEn: string;
  /** Claves de permiso: "productos", "nueva_venta", ... */
  permisos: string[];
}

export interface Permiso {
  clave: string;
  nombre: string;
}

export interface UsuarioPayload {
  nombre: string;
  correo: string;
  usuario: string;
  esAdmin: boolean;
  permisos: string[];
  clave?: string; // solo al crear
}
