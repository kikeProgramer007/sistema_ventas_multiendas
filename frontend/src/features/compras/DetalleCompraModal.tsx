import { useState } from 'react';
import { Modal } from '@/shared/components/Modal';
import { useAuth } from '@/features/auth/AuthContext';
import { formatearFechaHora } from '@/features/ventas/fechas';
import { useCompra } from './hooks';
import { AnularCompraModal } from './AnularCompraModal';
import { AlertaError } from '@/shared/components/AlertaError';
import { TextoPagoCompra } from './PagoCompra';

// Detalle de una compra. El administrador puede anularla si todavía no se vendió nada de ella.
export function DetalleCompraModal({ compraId, onCerrar }: { compraId: number; onCerrar: () => void }) {
  const { data: compra, isLoading, error } = useCompra(compraId);
  const { usuario } = useAuth();
  const [anulando, setAnulando] = useState(false);
  const numero = String(compraId).padStart(5, '0');
  const ingresoStock = !!compra?.observacion?.startsWith('Ingreso de stock');
  const titulo = ingresoStock ? `Ingreso de stock N° ${numero}` : `Compra N° ${numero}`;

  return (
    <>
    <Modal abierto tamano="lg" icono={ingresoStock ? 'cubes' : 'truck'} titulo={titulo} onCerrar={onCerrar}
      pie={
        <>
          {usuario?.esAdmin && compra && !compra.anulacion && (
            <button type="button" className="btn btn-sm btn-danger pull-left" onClick={() => setAnulando(true)}>
              <i className="ace-icon fa fa-ban" aria-hidden="true" /> {ingresoStock ? 'Anular ingreso' : 'Anular compra'}
            </button>
          )}
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>
        </>
      }>
      {isLoading && <p className="text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…</p>}
      {error && <AlertaError error={error} compacta />}
      {compra && (
        <>
          {compra.anulacion && (
            <div className="alert alert-danger alerta-compacta aviso-anulada">
              <strong><i className="ace-icon fa fa-ban" aria-hidden="true" /> {ingresoStock ? 'Ingreso anulado' : 'Compra anulada'}</strong> el {formatearFechaHora(compra.anulacion.fecha)}
              {compra.anulacion.usuario && <> por {compra.anulacion.usuario.nombre}</>}. Motivo: {compra.anulacion.motivo}
            </div>
          )}
          <dl className="datos-venta">
            <div><dt>Tipo</dt><dd>{ingresoStock ? <span className="label label-info label-sm">Ingreso de stock</span> : <span className="label label-success label-sm">Compra</span>}</dd></div>
            <div><dt>Fecha</dt><dd>{formatearFechaHora(compra.fecha)}</dd></div>
            <div><dt>Proveedor</dt><dd>{compra.proveedor?.nombre ?? '—'}</dd></div>
            <div><dt>Factura / nota</dt><dd>{compra.documento || '—'}</dd></div>
            <div><dt>Registró</dt><dd>{compra.usuario.nombre}</dd></div>
            <div><dt>Forma de pago</dt><dd><TextoPagoCompra pago={compra.pago} detallado /></dd></div>
          </dl>
          {compra.observacion && !ingresoStock && <p className="text-muted">{compra.observacion}</p>}
          <div className="table-responsive">
            <table className="table table-condensed">
              <thead>
                <tr><th>Producto</th><th className="text-right">Unidades</th><th className="text-right">Costo</th><th className="text-right">Subtotal</th></tr>
              </thead>
              <tbody>
                {compra.items.map((i) => (
                  <tr key={i.id}>
                    <td><strong className="producto-nombre">{i.producto.descripcion}</strong><small className="producto-sub">{i.producto.presentacion}</small></td>
                    <td className="text-right">{i.cantidad}</td>
                    <td className="text-right">{i.costo}</td>
                    <td className="text-right">{i.subtotal}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="fila-total"><td colSpan={3}>Total</td><td className="text-right">Bs {compra.total}</td></tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </Modal>
    {anulando && <AnularCompraModal compraId={compraId} onCerrar={() => setAnulando(false)} />}
    </>
  );
}
