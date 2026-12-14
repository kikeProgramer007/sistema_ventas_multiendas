import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { nombreCaja } from '@/features/caja/MovimientosCaja';
import { useAuth } from '@/features/auth/AuthContext';
import { Modal } from '@/shared/components/Modal';
import { AlertaError } from '@/shared/components/AlertaError';
import { notificar } from '@/shared/utils/notificar';
import { MOTIVOS_ANULAR_INGRESO } from '@/shared/utils/motivosAnulacion';
import { ingresosApi, NOMBRE_METODO, useAnularIngreso } from './api';

const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' });

// Detalle de un ingreso; el administrador lo puede anular con motivo.
export function DetalleIngresoModal({ ingresoId, onCerrar }: { ingresoId: number; onCerrar: () => void }) {
  const { usuario } = useAuth();
  const consulta = useQuery({ queryKey: ['ingresos', 'detalle', ingresoId], queryFn: () => ingresosApi.obtener(ingresoId) });
  const anular = useAnularIngreso();
  const [anulando, setAnulando] = useState(false);
  const [tipo, setTipo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const g = consulta.data;
  const numero = String(ingresoId).padStart(5, '0');

  const confirmar = async () => {
    if (!tipo) return notificar.error('Elige el motivo de la anulación');
    if (descripcion.trim().length < 5) return notificar.error('Describe qué pasó (mínimo 5 caracteres)');
    try {
      await anular.mutateAsync({ id: ingresoId, tipo, descripcion: descripcion.trim() });
      notificar.exito(g?.aCaja ? `Ingreso N° ${numero} anulado: el efectivo se descontó de la caja` : `Ingreso N° ${numero} anulado`);
      onCerrar();
    } catch (e) {
      notificar.error(e);
    }
  };

  return (
    <Modal
      abierto
      tamano="sm"
      icono="plus-circle"
      titulo={`Ingreso N° ${numero}`}
      ocupado={anular.isPending}
      onCerrar={onCerrar}
      pie={
        <>
          {usuario?.esAdmin && g && !g.anulado && !anulando && (
            <button type="button" className="btn btn-sm btn-danger" onClick={() => setAnulando(true)}>
              <i className="ace-icon fa fa-ban" aria-hidden="true" /> Anular ingreso
            </button>
          )}
          {anulando && (
            <button type="button" className="btn btn-sm btn-danger" onClick={() => void confirmar()} disabled={anular.isPending}>
              <i className={`ace-icon fa ${anular.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Confirmar anulación
            </button>
          )}
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>
            Cerrar
          </button>
        </>
      }
    >
      {consulta.error && <AlertaError error={consulta.error} />}
      {g && (
        <>
          {g.anulado && (
            <div className="alert alert-danger alerta-compacta">
              <i className="ace-icon fa fa-ban" aria-hidden="true" /> Anulado el {fechaHora(g.anuladoEn!)} por {g.anuladoPor}.
              <br />
              <small>{g.motivoAnulacion}</small>
            </div>
          )}
          <table className="table table-condensed tabla-detalle-gasto">
            <tbody>
              <tr><th>Fecha</th><td>{fechaHora(g.fecha)}</td></tr>
              <tr><th>Categoría</th><td>{g.categoria.nombre}</td></tr>
              <tr><th>Descripción</th><td>{g.descripcion}</td></tr>
              <tr><th>Monto</th><td><strong className="bigger-120">Bs {g.monto}</strong></td></tr>
              <tr><th>Recibido</th><td>{NOMBRE_METODO[g.metodo]}{g.metodo === 'mixto' && <span className="text-muted"> (efectivo {g.montoEfectivo} + QR {g.montoQr})</span>}{g.aCaja && <small className="text-muted"> · el efectivo entró a la caja</small>}</td></tr>
              <tr><th>Caja</th><td>{nombreCaja(g.turnoId)}</td></tr>
              <tr><th>Registró</th><td>{g.usuario.nombre}</td></tr>
            </tbody>
          </table>
          {anulando && (
            <div className="anular-gasto">
              <div className="alert alert-warning alerta-compacta">
                <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" />{' '}
                {g.aCaja ? 'Al anularlo, ese efectivo se descuenta de la caja. ' : ''}No se puede deshacer.
              </div>
              <div className="form-group form-group-sm">
                <label htmlFor="motivo-ingreso">Motivo</label>
                <select id="motivo-ingreso" className="form-control" value={tipo} onChange={(e) => setTipo(e.target.value)} autoFocus>
                  <option value="">Selecciona el motivo…</option>
                  {MOTIVOS_ANULAR_INGRESO.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="form-group form-group-sm">
                <label htmlFor="descripcion-ingreso">Descripción</label>
                <textarea id="descripcion-ingreso" className="form-control" rows={2} maxLength={150} placeholder="Ej: se registró dos veces la reposición de cambio" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
