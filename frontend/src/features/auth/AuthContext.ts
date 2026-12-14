import { createContext, useContext } from 'react';
import type { Usuario } from './types';

export interface AuthContextValor {
  usuario: Usuario | null;
  cargando: boolean;
  iniciarSesion: (usuario: string, clave: string) => Promise<void>;
  cerrarSesion: () => void;
  /** Vuelve a leer los datos del usuario (ej: después de editarse a sí mismo). */
  recargarUsuario: () => Promise<void>;
  /** true si el usuario es admin o tiene el permiso indicado. */
  puede: (permiso?: string) => boolean;
}

export const AuthContext = createContext<AuthContextValor | null>(null);

export function useAuth(): AuthContextValor {
  const valor = useContext(AuthContext);
  if (!valor) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return valor;
}
