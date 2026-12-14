import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { Modal } from '@/shared/components/Modal';
import type { VersionNueva } from './api';
import { useVersionSistema } from './hooks';

const CLAVE_OCULTA = 'farmacia.versionOcultada';
const tamano = (bytes: number) => (bytes > 1_048_576 ? `${Math.round(bytes / 1_048_576)} MB` : `${Math.ceil(bytes / 1024)} KB`);
const leerOculta = () => {
  try {
    return localStorage.getItem(CLAVE_OCULTA);
  } catch {
    return null;
  }
};

// Dos avisos arriba del contenido:
//  1. Para todos: la PC servidor se actualizó mientras esta pantalla estaba abierta → "Recargar".
//  2. Para el administrador: hay una versión nueva en Bitsys → "Ver novedades" / "Descargar".
export function AvisoVersion() {
  const { puede } = useAuth();
  const { data } = useVersionSistema();
  const alAbrir = useRef<string | null>(null);
  const [oculta, setOculta] = useState(leerOculta);
  const [viendoNovedades, setViendoNovedades] = useState<VersionNueva | null>(null);

  useEffect(() => {
    if (data && alAbrir.current === null) alAbrir.current = data.actual;
  }, [data]);

  if (!data) return null;

  // 1) El servidor ya tiene otra versión: esta pantalla quedó vieja.
  if (alAbrir.current !== null && data.actual !== alAbrir.current) {
    return (
      <div className="alert alert-success aviso-version" role="status">
        <span>
          <i className="ace-icon fa fa-refresh" aria-hidden="true" /> <strong>El sistema se actualizó a la versión {data.actual}.</strong> Recarga la pantalla para usarla.
        </span>
        <button type="button" className="btn btn-minier btn-success" onClick={() => window.location.reload()}>
          <i className="ace-icon fa fa-refresh" aria-hidden="true" /> Recargar
        </button>
      </div>
    );
  }

  // 2) Hay una versión nueva para descargar (solo el administrador).
  const nueva = data.nueva;
  if (!nueva || !puede('configuracion') || (!nueva.obligatoria && oculta === nueva.version)) return null;
  const ocultar = () => {
    try {
      localStorage.setItem(CLAVE_OCULTA, nueva.version);
    } catch {
      /* sin almacenamiento: se oculta solo en esta pantalla */
    }
    setOculta(nueva.version);
  };

  return (
    <div className={`alert ${nueva.obligatoria ? 'alert-warning' : 'alert-info'} aviso-version`} role="status">
      <span>
        <i className="ace-icon fa fa-cloud-download" aria-hidden="true" /> <strong>Hay una versión nueva del sistema: {nueva.version}</strong>
        {nueva.obligatoria ? ' (actualización importante)' : ''}. Tienes la {data.actual}.
      </span>
      <span className="aviso-version-botones">
        {nueva.notas && (
          <button type="button" className="btn btn-minier btn-white" onClick={() => setViendoNovedades(nueva)}>
            <i className="ace-icon fa fa-list" aria-hidden="true" /> Ver novedades
          </button>
        )}
        <a className="btn btn-minier btn-primary" href={nueva.descarga} target="_blank" rel="noopener noreferrer">
          <i className="ace-icon fa fa-download" aria-hidden="true" /> Descargar{nueva.tamano ? ` (${tamano(nueva.tamano)})` : ''}
        </a>
        {!nueva.obligatoria && (
          <button type="button" className="btn btn-minier btn-white" title="No volver a mostrar para esta versión" onClick={ocultar}>
            Ahora no
          </button>
        )}
      </span>
      {viendoNovedades && (
        <Modal
          abierto
          tamano="md"
          icono="list"
          titulo={`Novedades de la versión ${viendoNovedades.version}`}
          onCerrar={() => setViendoNovedades(null)}
          pie={
            <>
              <button type="button" className="btn btn-sm btn-default" onClick={() => setViendoNovedades(null)}>
                Cerrar
              </button>
              <a className="btn btn-sm btn-primary" href={viendoNovedades.descarga} target="_blank" rel="noopener noreferrer">
                <i className="ace-icon fa fa-download" aria-hidden="true" /> Descargar
              </a>
            </>
          }
        >
          <div style={{ whiteSpace: 'pre-wrap' }}>{viendoNovedades.notas}</div>
          <p className="small text-muted" style={{ marginTop: 12 }}>
            Ejecuta el instalador en la PC servidor, encima de la versión actual: tus datos se conservan y se hace un respaldo antes de actualizar.
          </p>
        </Modal>
      )}
    </div>
  );
}
