import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { http, httpArchivo } from '@/shared/api/http';
import { descargarArchivo } from '@/shared/utils/csv';
import { notificar } from '@/shared/utils/notificar';
import type { Licencia } from './api';
import { ActivarLicenciaModal } from './ActivarLicenciaModal';

// Terminó la prueba: en lugar de las pantallas se muestra esto. Los datos siguen guardados
// y se pueden respaldar; al activar, todo vuelve a funcionar igual.
export function PantallaBloqueo({ licencia }: { licencia: Licencia }) {
  const { puede, cerrarSesion } = useAuth();
  const [activando, setActivando] = useState(false);
  const [respaldando, setRespaldando] = useState(false);
  const esAdmin = puede('configuracion');

  const respaldar = async () => {
    setRespaldando(true);
    try {
      const r = await http<{ nombre: string }>('/respaldos', { method: 'POST' });
      descargarArchivo(r.nombre, await httpArchivo(`/respaldos/${encodeURIComponent(r.nombre)}`));
      notificar.exito('Respaldo descargado');
    } catch (e) {
      notificar.error(e);
    } finally {
      setRespaldando(false);
    }
  };

  return (
    <div className="pantalla-bloqueo">
      <div className="pantalla-bloqueo-caja">
        <i className="fa fa-lock pantalla-bloqueo-icono" aria-hidden="true" />
        <h2>Terminó el período de prueba</h2>
        <p>
          Para seguir usando el sistema hay que activarlo con el serial que entrega Bitsys.
          <br />
          <strong>Tus datos están guardados</strong>: al activar, todo vuelve a funcionar igual.
        </p>
        {licencia.aviso && <p className="text-warning">{licencia.aviso}</p>}
        {esAdmin ? (
          <div className="pantalla-bloqueo-botones">
            <button type="button" className="btn btn-primary" onClick={() => setActivando(true)}>
              <i className="ace-icon fa fa-key" aria-hidden="true" /> Activar sistema
            </button>
            <button type="button" className="btn btn-default" disabled={respaldando} onClick={() => void respaldar()}>
              <i className={`ace-icon fa ${respaldando ? 'fa-spinner fa-spin' : 'fa-download'}`} aria-hidden="true" /> Descargar respaldo de los datos
            </button>
          </div>
        ) : (
          <p className="text-muted">Pide al administrador que active el sistema.</p>
        )}
        <p className="small text-muted" style={{ marginTop: 16 }}>
          Código de equipo: <code>{licencia.equipo || '—'}</code> ·{' '}
          <a href="#" onClick={(e) => { e.preventDefault(); cerrarSesion(); }}>Cerrar sesión</a>
        </p>
      </div>
      {activando && <ActivarLicenciaModal onCerrar={() => setActivando(false)} />}
    </div>
  );
}
