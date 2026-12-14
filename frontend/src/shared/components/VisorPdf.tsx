import { useEffect, useRef, useState } from 'react';
import { AlertaError } from './AlertaError';

interface Props {
  /** Descarga el PDF (con el token de sesión). Se llama una vez al montar. */
  cargar: () => Promise<Blob>;
  /** Nombre del archivo al pulsar "Descargar". */
  nombreArchivo: string;
  /** Texto accesible del visor. */
  titulo: string;
  /** Clase extra para el alto (ej: ticket chico, reporte grande). */
  className?: string;
}

// Muestra un PDF dentro de la pantalla con botones Imprimir y Descargar.
// El PDF se pide con el token y se muestra desde una URL local temporal.
// Para volver a cargarlo (ej: la venta se anuló), cambia la `key` del componente.
export function VisorPdf({ cargar, nombreArchivo, titulo, className }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const cargarRef = useRef(cargar);

  useEffect(() => {
    let urlLocal: string | null = null;
    let activo = true;
    cargarRef.current()
      .then((pdf) => {
        urlLocal = URL.createObjectURL(pdf);
        if (activo) setUrl(urlLocal);
      })
      .catch((e: unknown) => activo && setError(e));
    return () => {
      activo = false;
      if (urlLocal) URL.revokeObjectURL(urlLocal); // libera memoria al cerrar
    };
  }, []);

  if (error) return <AlertaError error={error} titulo="No se pudo generar el PDF" />;

  return (
    <div className={`visor-pdf ${className ?? ''}`}>
      <div className="visor-pdf-acciones">
        <button type="button" className="btn btn-sm btn-default" disabled={!url} onClick={() => iframeRef.current?.contentWindow?.print()}>
          <i className="ace-icon fa fa-print" aria-hidden="true" /> Imprimir
        </button>
        {url && (
          <a className="btn btn-sm btn-default" href={url} download={nombreArchivo}>
            <i className="ace-icon fa fa-download" aria-hidden="true" /> Descargar
          </a>
        )}
      </div>
      {url ? (
        <iframe ref={iframeRef} src={url} title={titulo} className="visor-pdf-iframe" />
      ) : (
        <div className="visor-pdf-cargando">
          <i className="fa fa-spinner fa-spin" aria-hidden="true" /> Generando PDF…
        </div>
      )}
    </div>
  );
}
