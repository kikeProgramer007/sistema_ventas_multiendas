import { Modal } from '@/shared/components/Modal';
import { VisorPdf } from '@/shared/components/VisorPdf';

interface Props {
  titulo: string;
  nombreArchivo: string;
  cargar: () => Promise<Blob>;
  onCerrar: () => void;
}

// Vista previa del reporte en tamaño carta, con Imprimir y Descargar.
export function ReportePdfModal({ titulo, nombreArchivo, cargar, onCerrar }: Props) {
  return (
    <Modal abierto tamano="lg" icono="file-pdf-o" titulo={titulo} onCerrar={onCerrar}
      pie={<button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>}>
      <VisorPdf cargar={cargar} nombreArchivo={nombreArchivo} titulo={titulo} className="visor-reporte" />
    </Modal>
  );
}
