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
}

// Resumen bajo los ítems seleccionados: unidades, subtotal, descuentos y el total destacado.
export function TotalesSeleccion({ unidades, subtotal, descuentos, total, etiquetaTotal, servicios }: Props) {
  return (
    <dl className="sel-totales">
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
      <div className="sel-total">
        <dt>{etiquetaTotal}</dt>
        <dd>Bs {aMonto(total)}</dd>
      </div>
    </dl>
  );
}
