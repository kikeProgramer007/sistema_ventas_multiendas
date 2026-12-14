interface Props {
  id?: string;
  /** Cantidad actual; '' mientras el campo está vacío (escribiendo). */
  valor: number | '';
  onCambiar: (valor: number | '') => void;
  min?: number;
  max?: number;
  /** Texto para lectores de pantalla (ej: "Cantidad de Paracetamol"). */
  etiqueta: string;
  invalido?: boolean;
  disabled?: boolean;
  /** 'bloque' ocupa todo el ancho (formularios); por defecto es compacto (tablas). */
  ancho?: 'compacto' | 'bloque';
  autoFocus?: boolean;
  /** 'spinner': grande, con − rojo y + verde (como el spinner de Ace). Para pantallas donde la cantidad es lo principal. */
  variante?: 'normal' | 'spinner';
}

// Campo de cantidad con botones − y + (mismo estilo en la caja, compras, productos y ajustes).
// Se puede escribir el número; al salir del campo se ajusta al mínimo y máximo.
export function ControlCantidad({ id, valor, onCambiar, min = 1, max = 1_000_000, etiqueta, invalido, disabled, ancho = 'compacto', autoFocus, variante = 'normal' }: Props) {
  const ajustar = (n: number) => Math.max(min, Math.min(max, Math.trunc(n)));
  const actual = valor === '' ? min - 1 : valor;
  const spinner = variante === 'spinner';

  return (
    <div className={`input-group input-group-sm control-cantidad${ancho === 'bloque' ? ' control-cantidad-bloque' : ''}${spinner ? ' control-cantidad-spinner' : ''}${invalido ? ' has-error' : ''}`}>
      <span className="input-group-btn">
        <button type="button" className={`btn ${spinner ? 'btn-danger' : 'btn-default'}`} aria-label="Restar uno" disabled={disabled || actual <= min}
          onClick={() => onCambiar(ajustar(actual - 1))}>
          <i className="fa fa-minus" aria-hidden="true" />
        </button>
      </span>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        className="form-control text-center"
        aria-label={etiqueta}
        min={min}
        max={max}
        step={1}
        disabled={disabled}
        autoFocus={autoFocus}
        value={valor}
        onChange={(e) => onCambiar(e.target.value === '' ? '' : ajustar(Number(e.target.value)))}
        onBlur={() => valor === '' || onCambiar(ajustar(valor))}
        onFocus={(e) => e.target.select()}
        onMouseUp={(e) => e.preventDefault()}
      />
      <span className="input-group-btn">
        <button type="button" className={`btn ${spinner ? 'btn-success' : 'btn-default'}`} aria-label="Sumar uno" disabled={disabled || actual >= max}
          onClick={() => onCambiar(ajustar(Math.max(actual, min - 1) + 1))}>
          <i className="fa fa-plus" aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}
