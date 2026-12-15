import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

interface Props {
  valor: number;
  onCambiar: (valor: number) => void;
  min: number;
  max: number;
  paso?: number;
  /** Texto para lectores de pantalla (ej: "Tamaño de la imagen"). */
  etiqueta: string;
  /** Se agrega al valor en el globo (ej: "px"). */
  unidad?: string;
}

// Slider de jQuery UI con el aspecto de Ace (ui-slider, ui-slider-range, ui-slider-handle), sin jQuery.
// Se arrastra con el mouse o el dedo; con el teclado: ← → ↑ ↓, Re Pág / Av Pág, Inicio y Fin.
// Mientras se arrastra o tiene el foco muestra el valor en un globo, como el demo de Ace.
export function SliderAce({ valor, onCambiar, min, max, paso = 1, etiqueta, unidad = '' }: Props) {
  const pista = useRef<HTMLDivElement>(null);
  const [activo, activar] = useState(false);
  const ajustar = (v: number) => Math.min(max, Math.max(min, Math.round((v - min) / paso) * paso + min));
  const porcentaje = ((valor - min) / (max - min)) * 100;

  function desde(e: PointerEvent) {
    const r = pista.current!.getBoundingClientRect();
    onCambiar(ajustar(min + ((e.clientX - r.left) / r.width) * (max - min)));
  }
  function tecla(e: KeyboardEvent) {
    const grande = Math.max(paso, Math.round((max - min) / 10 / paso) * paso);
    const cambios: Record<string, number> = {
      ArrowLeft: valor - paso,
      ArrowDown: valor - paso,
      ArrowRight: valor + paso,
      ArrowUp: valor + paso,
      PageDown: valor - grande,
      PageUp: valor + grande,
      Home: min,
      End: max,
    };
    if (!(e.key in cambios)) return;
    e.preventDefault();
    onCambiar(ajustar(cambios[e.key]));
  }

  return (
    <div
      ref={pista}
      className="slider-ace ui-slider ui-slider-horizontal ui-widget ui-widget-content ui-corner-all"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        activar(true);
        desde(e);
        e.currentTarget.querySelector<HTMLElement>('.ui-slider-handle')?.focus();
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && desde(e)}
      onPointerUp={() => activar(false)}
    >
      <div className="ui-slider-range ui-slider-range-min ui-widget-header ui-corner-all" style={{ width: `${porcentaje}%` }} />
      <span
        className="ui-slider-handle ui-state-default ui-corner-all"
        role="slider"
        tabIndex={0}
        aria-label={etiqueta}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={valor}
        aria-valuetext={`${valor}${unidad}`}
        style={{ left: `${porcentaje}%` }}
        onKeyDown={tecla}
        onFocus={() => activar(true)}
        onBlur={() => activar(false)}
      >
        {activo && (
          <span className="tooltip top in slider-ace-globo" aria-hidden="true">
            <span className="tooltip-arrow" />
            <span className="tooltip-inner">
              {valor}
              {unidad}
            </span>
          </span>
        )}
      </span>
    </div>
  );
}
