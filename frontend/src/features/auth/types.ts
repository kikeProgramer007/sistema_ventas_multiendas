export interface Usuario {
  id: number;
  nombre: string;
  usuario: string;
  esAdmin: boolean;
  permisos: string[];
}

export interface RespuestaLogin {
  token: string;
  usuario: Usuario;
}
