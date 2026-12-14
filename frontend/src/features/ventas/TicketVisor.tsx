import { VisorPdf } from '@/shared/components/VisorPdf';
import { ventasApi } from './api';

// Ticket de 80 mm de una venta, listo para imprimir o descargar.
export function TicketVisor({ ventaId }: { ventaId: number }) {
  const numero = String(ventaId).padStart(6, '0');
  return (
    <VisorPdf
      cargar={() => ventasApi.ticket(ventaId)}
      nombreArchivo={`ticket-${numero}.pdf`}
      titulo={`Ticket de la venta ${numero}`}
      className="visor-ticket"
    />
  );
}
