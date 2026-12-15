import { aMonto } from '../dinero';
import './seleccion.css';

interface Props {
  /** Ítems elegidos (líneas). La barra no se muestra si no hay ninguno. */
  items: number;
  total: number;
  /** "Ver venta", "Ver cotización"… */
  texto: string;
}

// En celulares y tablets los paneles quedan uno debajo del otro: esta barra queda pegada abajo
// mientras se mira el catálogo y lleva al panel de ítems y cobro (oculta desde 992 px).
export function BarraSeleccionMovil({ items, total, texto }: Props) {
  if (items === 0) return null;
  const irAlPanel = (e: React.MouseEvent<HTMLButtonElement>) => {
    const panel = e.currentTarget.closest('.sel-layout')?.querySelector('.sel-panel');
    panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <div className="sel-barra-movil">
      <button type="button" className="btn btn-primary btn-block" onClick={irAlPanel}>
        <span className="badge">{items}</span>
        <span className="sel-barra-texto">{texto}</span>
        <strong>Bs {aMonto(total)}</strong>
        <i className="ace-icon fa fa-chevron-down" aria-hidden="true" />
      </button>
    </div>
  );
}
