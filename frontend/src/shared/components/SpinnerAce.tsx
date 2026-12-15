import { useState } from 'react';

interface Props {
  id?: string;
  valor: number;
  onCambiar: (valor: number) => void;
  min: number;
  max: number;
  /** Texto para lectores de pantalla (ej: "Columnas del catálogo"). */
  etiqueta: string;
}

// Spinner de Ace (ace-spinner con flechas ▲ ▼ a la derecha), sin jQuery.
// Se puede escribir el número; ↑ ↓ suben y bajan; al salir del campo se ajusta al mínimo y máximo.
export function SpinnerAce({ id, valor, onCambiar, min, max, etiqueta }: Props) {
  const [texto, escribir] = useState<string | null>(null);
  const ajustar = (n: number) => Math.max(min, Math.min(max, Math.trunc(n)));
  const confirmar = () => {
    if (texto !== null && texto.trim() !== '' && !Number.isNaN(Number(texto))) onCambiar(ajustar(Number(texto)));
    escribir(null);
  };
  return (
    <div className="ace-spinner middle spinner-ace">
      <div className="input-group">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          className="spinbox-input form-control text-center"
          aria-label={etiqueta}
          role="spinbutton"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={valor}
          value={texto ?? valor}
          onChange={(e) => escribir(e.target.value.replace(/\D/g, '').slice(0, 3))}
          onBlur={confirmar}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') confirmar();
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              escribir(null);
              onCambiar(ajustar(valor + (e.key === 'ArrowUp' ? 1 : -1)));
            }
          }}
        />
        <div className="spinbox-buttons input-group-btn btn-group-vertical">
          <button type="button" className="btn spinbox-up btn-sm btn-info" aria-label="Aumentar" disabled={valor >= max} onClick={() => onCambiar(ajustar(valor + 1))}>
            <i className="icon-only ace-icon fa fa-chevron-up" aria-hidden="true" />
          </button>
          <button type="button" className="btn spinbox-down btn-sm btn-info" aria-label="Disminuir" disabled={valor <= min} onClick={() => onCambiar(ajustar(valor - 1))}>
            <i className="icon-only ace-icon fa fa-chevron-down" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
