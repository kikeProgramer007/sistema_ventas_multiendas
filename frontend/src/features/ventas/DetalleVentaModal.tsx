import { useState } from 'react';
import { Modal } from '@/shared/components/Modal';
import { useAuth } from '@/features/auth/AuthContext';
import { useVenta } from './hooks';
import { TicketVisor } from './TicketVisor';
import { formatearFechaHora } from './fechas';
import { AnularVentaModal } from './AnularVentaModal';
import { AlertaError } from '@/shared/components/AlertaError';

const TEXTO_PAGO = { efectivo: 'Efectivo', qr: 'QR', mixto: 'Mixto' } as const;

// Detalle de una venta del historial, con su ticket para reimprimir.
export function DetalleVentaModal({ ventaId, onCerrar }: { ventaId: number; onCerrar: () => void }) {
  const { data: venta, isLoading, error } = useVenta(ventaId);
  const { puede } = useAuth();
  const [anulando, setAnulando] = useState(false);
  const puedeAnular = puede('anular_ventas') && venta !== undefined && venta.anulacion === null;

  return (
    <>
    <Modal abierto tamano="lg" icono="file-text-o" titulo={`Venta N° ${String(ventaId).padStart(6, '0')}`} onCerrar={onCerrar}
      pie={
        <>
          {puedeAnular && (
            <button type="button" className="btn btn-sm btn-danger pull-left" onClick={() => setAnulando(true)}>
              <i className="ace-icon fa fa-ban" aria-hidden="true" /> Anular venta
            </button>
          )}
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>
        </>
      }>
      {isLoading && <p className="text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…</p>}
      {error && <AlertaError error={error} compacta />}
      {venta && (
        <div className="row">
          <div className="col-md-7">
            {venta.anulacion && (
              <div className="alert alert-danger alerta-compacta aviso-anulada">
                <strong><i className="ace-icon fa fa-ban" aria-hidden="true" /> Venta anulada</strong> el {formatearFechaHora(venta.anulacion.fecha)}
                {venta.anulacion.usuario && <> por {venta.anulacion.usuario.nombre}</>}.
                <br />Motivo: {venta.anulacion.motivo}
              </div>
            )}
            <dl className="datos-venta">
              <div><dt>Fecha</dt><dd>{formatearFechaHora(venta.fecha)}</dd></div>
              <div><dt>Cliente</dt><dd>{venta.cliente.nombre}</dd></div>
              <div><dt>Atendió</dt><dd>{venta.usuario.nombre}</dd></div>
            </dl>
            <table className="table table-condensed">
              <thead>
                <tr><th>Producto</th><th className="text-center">Cant.</th><th className="text-right">Precio</th><th className="text-right">Desc.</th><th className="text-right">Importe</th></tr>
              </thead>
              <tbody>
                {venta.detalles.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong className="producto-nombre">{d.tipo === 'servicio' && <i className="ace-icon fa fa-stethoscope blue" aria-hidden="true" />} {d.descripcion}</strong>
                      <small className="producto-sub">
                        {d.tipo === 'servicio' ? 'Servicio' : d.codigo}
                      </small>
                    </td>
                    <td className="text-center">{d.cantidad}</td>
                    <td className="text-right">{d.precio}</td>
                    <td className="text-right">{d.descuento === '0.00' ? '—' : `-${d.descuento}`}</td>
                    <td className="text-right">{d.total}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="fila-total"><td colSpan={4}>Total</td><td className="text-right">Bs {venta.total}</td></tr>
                <tr><td colSpan={4}>Forma de pago</td><td className="text-right">{TEXTO_PAGO[venta.pago.metodo]}{venta.pago.metodo === 'mixto' && ` (QR ${venta.pago.qr} + efectivo ${venta.pago.efectivo})`}</td></tr>
                {venta.importeRecibido && <tr><td colSpan={4}>Efectivo recibido / Cambio</td><td className="text-right">{venta.importeRecibido} / {venta.cambio}</td></tr>}
              </tfoot>
            </table>
          </div>
          <div className="col-md-5">
            {/* La key fuerza a regenerar el PDF cuando la venta se anula (lleva el sello). */}
            <TicketVisor key={venta.anulacion ? 'anulada' : 'vigente'} ventaId={ventaId} />
          </div>
        </div>
      )}
    </Modal>
    {anulando && venta && <AnularVentaModal venta={venta} onCerrar={() => setAnulando(false)} />}
    </>
  );
}
