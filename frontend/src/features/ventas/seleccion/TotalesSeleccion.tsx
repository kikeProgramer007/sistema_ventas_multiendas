import { aMonto } from '../dinero';
import './seleccion.css';

interface Props {
  unidades: number;
  /** Suma de precios por cantidad, antes de descuentos. */
  subtotal: number;
  descuentos: number;
  total: number;
  /** "Total cotizado", "Total a cobrar"… */
  etiquetaTotal: string;
  /** Importe de servicios, si la tienda los vende. */
  servicios?: number;
  /** Una sola línea (unidades, descuento y total), para dejar más alto a los ítems (Nueva venta). */
  compacto?: boolean;
}

// Resumen bajo los ítems seleccionados: unidades, subtotal, descuentos y el total destacado.
export function TotalesSeleccion({ unidades, subtotal, descuentos, total, etiquetaTotal, servicios, compacto }: Props) {
  if (compacto) {
    return (
      <div className="sel-totales-linea">
        <span className="sel-totales-linea-info">
          <strong>{unidades}</strong> {unidades === 1 ? 'unidad' : 'unidades'}
          {servicios ? <span> · Servicios Bs {aMonto(servicios)}</span> : null}
          {descuentos > 0 && <span className="sel-descuento"> · Desc. − Bs {aMonto(descuentos)}</span>}
          {descuentos > 0 && <span className="hidden-xs"> · Subtotal Bs {aMonto(subtotal)}</span>}
        </span>
        <strong className="sel-totales-linea-total"><span className="sr-only">{etiquetaTotal}: </span>Bs {aMonto(total)}</strong>
      </div>
    );
  }
  return (
    <div className="sel-totales">
      <dl className="sel-totales-lista">
      <div>
        <dt>Total ítems</dt>
        <dd>
          {unidades} {unidades === 1 ? 'unidad' : 'unidades'}
        </dd>
      </div>
      {servicios !== undefined && (
        <div>
          <dt>Servicios</dt>
          <dd>Bs {aMonto(servicios)}</dd>
        </div>
      )}
      <div>
        <dt>Subtotal</dt>
        <dd>Bs {aMonto(subtotal)}</dd>
      </div>
      <div className={descuentos > 0 ? 'sel-descuento' : undefined}>
        <dt>Descuentos</dt>
        <dd>{descuentos > 0 ? `− Bs ${aMonto(descuentos)}` : 'Bs 0.00'}</dd>
      </div>
      </dl>
      <div className="sel-total-fila">
        <dl className="sel-total">
          <dt>{etiquetaTotal}</dt>
          <dd>Bs {aMonto(total)}</dd>
        </dl>
      </div>
    </div>
  );
}
