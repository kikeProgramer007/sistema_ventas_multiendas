import { useEffect } from 'react';
import { describirError } from '@/shared/utils/errores';
import { hayVentanaAbierta, mostrarError } from '@/shared/utils/notificar';

interface Props {
  error: unknown;
  /** Título propio (si no, el del tipo de error: "Sin permiso", "Error del servidor"…). */
  titulo?: string;
  /** Botón para volver a intentar (ej: recargar la consulta). */
  onReintentar?: () => void;
  compacta?: boolean;
}

// Errores ya mostrados en ventana: cada error se abre una sola vez (aunque la pantalla se vuelva a dibujar).
const mostrados = new WeakSet<object>();

// Error dentro de una pantalla: se abre la ventana de SweetAlert con el mensaje y el detalle plegado,
// y en la pantalla queda una línea para volver a verlo o reintentar.
export function AlertaError({ error, titulo, onReintentar, compacta }: Props) {
  const info = describirError(error);

  useEffect(() => {
    if (typeof error !== 'object' || error === null || mostrados.has(error)) return;
    mostrados.add(error);
    // Si ya hay una ventana abierta (ej: varios errores a la vez), no se tapa: queda la línea con "Ver detalle".
    if (!hayVentanaAbierta()) void mostrarError(error, titulo);
  }, [error, titulo]);

  return (
    <div className={`alert alert-danger alerta-error-linea${compacta ? ' alerta-compacta' : ''}`} role="alert">
      <span className="alerta-error-texto">
        <i className="ace-icon fa fa-exclamation-circle" aria-hidden="true" /> <strong>{titulo ?? info.titulo}:</strong> {info.mensaje}
      </span>
      <span className="alerta-error-botones">
        <button type="button" className="btn btn-minier btn-white btn-danger" onClick={() => void mostrarError(error, titulo)}>
          <i className="ace-icon fa fa-search" aria-hidden="true" /> Ver detalle
        </button>
        {onReintentar && (
          <button type="button" className="btn btn-minier btn-danger" onClick={onReintentar}>
            <i className="ace-icon fa fa-refresh" aria-hidden="true" /> Reintentar
          </button>
        )}
      </span>
    </div>
  );
}
