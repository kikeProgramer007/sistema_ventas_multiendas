import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from './AuthContext';
import { CargandoPantalla } from '@/shared/components/Cargando';

// Exige sesión (y opcionalmente un permiso) para mostrar una pantalla.
export function RutaProtegida({ permiso, children }: { permiso?: string; children: ReactNode }) {
  const { usuario, cargando, puede } = useAuth();
  const ubicacion = useLocation();

  if (cargando) {
    return <CargandoPantalla />;
  }
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />;
  if (!puede(permiso)) return <SinPermiso />;
  return children;
}

function SinPermiso() {
  return (
    <div className="alert alert-warning">
      <i className="fa fa-lock" aria-hidden="true" /> No tienes permiso para ver esta sección.
      Pide acceso al administrador.
    </div>
  );
}
