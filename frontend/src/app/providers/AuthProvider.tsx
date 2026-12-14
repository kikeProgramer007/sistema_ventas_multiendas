import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SESION_EXPIRADA } from '@/shared/api/http';
import { tokenStorage } from '@/shared/api/tokenStorage';
import { authApi } from '../../features/auth/api';
import { AuthContext, type AuthContextValor } from '../../features/auth/AuthContext';
import type { Usuario } from '../../features/auth/types';

// Mantiene la sesión: al abrir la app valida el token guardado con /auth/me.
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(() => tokenStorage.leer() !== null);

  useEffect(() => {
    if (!tokenStorage.leer()) return;
    let activo = true;
    authApi
      .yo()
      .then((u) => activo && setUsuario(u))
      .catch(() => activo && tokenStorage.borrar())
      .finally(() => activo && setCargando(false));
    return () => {
      activo = false;
    };
  }, []);

  const cerrarSesion = useCallback(() => {
    tokenStorage.borrar();
    setUsuario(null);
    queryClient.clear();
  }, [queryClient]);

  // El cliente HTTP avisa cuando el backend responde 401 (token vencido o usuario desactivado).
  useEffect(() => {
    window.addEventListener(SESION_EXPIRADA, cerrarSesion);
    return () => window.removeEventListener(SESION_EXPIRADA, cerrarSesion);
  }, [cerrarSesion]);

  const iniciarSesion = useCallback(async (nombreUsuario: string, clave: string) => {
    const { token, usuario: u } = await authApi.login(nombreUsuario, clave);
    tokenStorage.guardar(token);
    setUsuario(u);
  }, []);

  const recargarUsuario = useCallback(async () => {
    setUsuario(await authApi.yo());
  }, []);

  const puede = useCallback(
    (permiso?: string) => !!usuario && (!permiso || usuario.esAdmin || usuario.permisos.includes(permiso)),
    [usuario],
  );

  const valor = useMemo<AuthContextValor>(
    () => ({ usuario, cargando, iniciarSesion, cerrarSesion, recargarUsuario, puede }),
    [usuario, cargando, iniciarSesion, cerrarSesion, recargarUsuario, puede],
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}
