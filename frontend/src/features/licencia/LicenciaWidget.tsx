import { useState } from 'react';
import { Widget } from '@/shared/components/Widget';
import { AlertaError } from '@/shared/components/AlertaError';
import { useLicencia } from './hooks';
import { useBuscarActualizaciones } from '@/features/actualizaciones/hooks';
import { notificar } from '@/shared/utils/notificar';
import { ActivarLicenciaModal } from './ActivarLicenciaModal';
import { DatoOculto } from '@/shared/components/DatoOculto';

const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-BO', { day: '2-digit', month: 'long', year: 'numeric' }) : '—');

// Configuración → Licencia: estado, empresa, serial y código de equipo.
export function LicenciaWidget() {
  const { data: l, error } = useLicencia();
  const [activando, setActivando] = useState(false);
  const buscar = useBuscarActualizaciones();

  const buscarActualizaciones = async () => {
    try {
      const e = await buscar.mutateAsync();
      if (e.nueva) notificar.info(`Hay una versión nueva: ${e.nueva.version}. Mira el aviso arriba para descargarla.`);
      else notificar.exito(`Tienes la última versión (${e.actual})`);
    } catch (error) {
      notificar.error(error);
    }
  };

  return (
    <Widget
      titulo="Licencia"
      icono="certificate"
      acciones={
        l && l.estado !== 'activada' ? (
          <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setActivando(true)}>
            <i className="ace-icon fa fa-key" aria-hidden="true" /> Activar
          </button>
        ) : undefined
      }
    >
      {error && <AlertaError error={error} compacta />}
      {l && (
        <table className="table table-condensed no-margin-bottom">
          <tbody>
            <tr>
              <th>Estado</th>
              <td>
                {l.estado === 'activada' ? (
                  <span className="label label-success">Activada</span>
                ) : l.estado === 'prueba' ? (
                  <span className="label label-warning">Prueba · {l.diasRestantes} {l.diasRestantes === 1 ? 'día' : 'días'}</span>
                ) : (
                  <span className="label label-danger">{l.modalidad === 'SUSCRIPCION' ? 'Suscripción vencida' : 'Prueba terminada'}</span>
                )}
              </td>
            </tr>
            {l.modalidad === 'SUSCRIPCION' && (
              <>
                <tr><th>Plan</th><td>{l.plan ?? '—'}</td></tr>
                <tr><th>Vence</th><td>{fecha(l.vence)}{l.diasParaVencer !== null && l.estado === 'activada' ? ` (${l.diasParaVencer} ${l.diasParaVencer === 1 ? 'día' : 'días'})` : ''}</td></tr>
              </>
            )}
            {l.estado === 'activada' || l.modalidad === 'SUSCRIPCION' ? (
              <>
                <tr><th>Licenciado a</th><td>{l.empresa}</td></tr>
                <tr><th>Serial</th><td>{l.serial ? <DatoOculto valor={l.serial} nombre="serial" /> : "—"}</td></tr>
                <tr><th>Activada el</th><td>{fecha(l.activadaEn)}</td></tr>
              </>
            ) : (
              <tr><th>Prueba hasta</th><td>{fecha(l.pruebaHasta)}</td></tr>
            )}
            <tr><th>Código de equipo</th><td><code>{l.equipo || '—'}</code></td></tr>
            <tr>
              <th>Versión</th>
              <td>
                {l.version}{' '}
                <button type="button" className="btn btn-minier btn-white" disabled={buscar.isPending} onClick={() => void buscarActualizaciones()}>
                  <i className={`ace-icon fa ${buscar.isPending ? 'fa-spinner fa-spin' : 'fa-cloud-download'}`} aria-hidden="true" /> Buscar actualizaciones
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      )}
      {l?.aviso && <p className="text-warning small no-margin-bottom">{l.aviso}</p>}
      {activando && <ActivarLicenciaModal onCerrar={() => setActivando(false)} />}
    </Widget>
  );
}
