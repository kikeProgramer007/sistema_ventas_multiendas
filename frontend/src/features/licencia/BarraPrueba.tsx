import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import type { Licencia } from './api';
import { ActivarLicenciaModal } from './ActivarLicenciaModal';
import { modalidad } from '@/features/tienda/perfil';

// Aviso arriba del contenido mientras el sistema está en período de prueba.
export function BarraPrueba({ licencia }: { licencia: Licencia }) {
  const { puede } = useAuth();
  const [activando, setActivando] = useState(false);
  if (licencia.estado !== 'prueba' || modalidad === 'nube') return null;
  const urgente = licencia.diasRestantes <= 7;
  const dias = licencia.diasRestantes === 1 ? 'queda 1 día' : `quedan ${licencia.diasRestantes} días`;

  return (
    <div className={`alert ${urgente ? 'alert-warning' : 'alert-info'} barra-prueba`} role="status">
      <span>
        <i className={`ace-icon fa ${urgente ? 'fa-exclamation-triangle' : 'fa-clock-o'}`} aria-hidden="true" /> <strong>Modo prueba:</strong> {dias}.
        {licencia.aviso && <> {licencia.aviso}</>}
      </span>
      {puede('configuracion') ? (
        <button type="button" className="btn btn-minier btn-primary" onClick={() => setActivando(true)}>
          <i className="ace-icon fa fa-key" aria-hidden="true" /> Activar
        </button>
      ) : (
        <span className="text-muted small">Pide al administrador que active el sistema.</span>
      )}
      {activando && <ActivarLicenciaModal onCerrar={() => setActivando(false)} />}
    </div>
  );
}
