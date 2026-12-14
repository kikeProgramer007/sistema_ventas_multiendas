import { Modal } from '@/shared/components/Modal';
import { TicketVisor } from './TicketVisor';
import type { VentaRegistrada } from './types';

// Confirmación después de cobrar: resumen + ticket listo para imprimir.
export function VentaExitosaModal({ venta, onNuevaVenta }: { venta: VentaRegistrada; onNuevaVenta: () => void }) {
  return (
    <Modal
      abierto
      tamano="md"
      icono="check-circle"
      titulo={`Venta N° ${String(venta.id).padStart(6, '0')} registrada`}
      onCerrar={onNuevaVenta}
      pie={
        <button type="button" className="btn btn-sm btn-primary" onClick={onNuevaVenta}>
          <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nueva venta <kbd>Enter</kbd>
        </button>
      }
    >
      <div className="venta-exitosa">
        <div className="venta-exitosa-cifras">
          <div><span>Total</span><strong>Bs {venta.total}</strong></div>
          {venta.pago.metodo !== 'efectivo' && <div><span>Por QR</span><strong>Bs {venta.pago.qr}</strong></div>}
          {venta.importeRecibido && <div><span>Efectivo recibido</span><strong>Bs {venta.importeRecibido}</strong></div>}
          {venta.cambio && <div className="cifra-cambio"><span>Cambio</span><strong>Bs {venta.cambio}</strong></div>}
        </div>
        <TicketVisor ventaId={venta.id} />
      </div>
    </Modal>
  );
}

