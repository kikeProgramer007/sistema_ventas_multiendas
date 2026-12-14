import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { useConfiguracion } from '@/features/configuracion/hooks';
import { useTurnoActual, type TurnoCaja } from './turnos';
import { CerrarCajaModal, TicketCajaModal } from './TurnoCaja';

/**
 * Aviso en todas las pantallas cuando el cajero dejó su caja abierta de un día anterior.
 * Según Configuración, solo avisa o además no deja vender hasta cerrarla y abrir una nueva.
 */
export function AvisoCajaDiaAnterior() {
  const { puede } = useAuth();
  const vende = puede('nueva_venta');
  const turno = useTurnoActual(vende);
  const config = useConfiguracion(vende);
  const [cerrando, setCerrando] = useState(false);
  const [cierre, setCierre] = useState<TurnoCaja | null>(null);
  const t = turno.data;

  if (cierre) return <TicketCajaModal turno={cierre} onCerrar={() => setCierre(null)} />;
  // El servidor marca la caja de un día anterior; la caja se vuelve a consultar al volver a la ventana o al vender.
  if (!t?.deDiaAnterior) return null;

  const bloquea = config.data?.cajaDiaAnterior === 'bloquear';
  const f = new Date(t.abiertaEn);
  // "domingo 29/11 a las 18:30"
  const desde = `${f.toLocaleDateString('es-BO', { weekday: 'long', day: '2-digit', month: '2-digit' }).replace(',', '')} a las ${f.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
  return (
    <div className={`alert ${bloquea ? 'alert-danger' : 'alert-warning'} aviso-caja-dia`} role="alert">
      <i className={`ace-icon fa ${bloquea ? 'fa-lock' : 'fa-exclamation-triangle'} bigger-130`} aria-hidden="true" />
      <div>
        <strong>Tu caja está abierta desde el {desde}.</strong>{' '}
        {bloquea
          ? 'No podrás vender ni mover efectivo hasta cerrarla. Cuenta el efectivo, ciérrala y abre una nueva para hoy.'
          : 'Ciérrala contando el efectivo y abre una nueva para hoy, así cada día cuadra por separado.'}
      </div>
      <button type="button" className={`btn btn-sm ${bloquea ? 'btn-danger' : 'btn-warning'}`} onClick={() => setCerrando(true)}>
        <i className="ace-icon fa fa-lock" aria-hidden="true" /> Cerrar caja
      </button>
      {cerrando && <CerrarCajaModal turno={t} onCerrar={() => setCerrando(false)} onCerrada={(c) => { setCerrando(false); setCierre(c); }} />}
    </div>
  );
}
