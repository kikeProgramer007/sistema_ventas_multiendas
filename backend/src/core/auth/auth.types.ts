// Usuario autenticado que queda disponible en cada petición (req.user).
export interface UsuarioSesion {
  id: number;
  nombre: string;
  usuario: string;
  esAdmin: boolean;
  permisos: string[];
}

export interface JwtPayload {
  sub: number;
  /** Huella de la contraseña: si la contraseña cambia, las sesiones anteriores dejan de valer. */
  k: string;
}
