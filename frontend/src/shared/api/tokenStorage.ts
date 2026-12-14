// Guarda el token de sesión en el navegador.
const CLAVE = 'farmacia.token';

export const tokenStorage = {
  leer(): string | null {
    try {
      return localStorage.getItem(CLAVE);
    } catch {
      return null;
    }
  },
  guardar(token: string) {
    try {
      localStorage.setItem(CLAVE, token);
    } catch {
      /* navegador sin almacenamiento: la sesión dura mientras la pestaña esté abierta */
    }
  },
  borrar() {
    try {
      localStorage.removeItem(CLAVE);
    } catch {
      /* nada que borrar */
    }
  },
};
