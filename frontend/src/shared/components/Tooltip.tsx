import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export type PosicionTooltip = 'top' | 'bottom' | 'left' | 'right';
export type TonoTooltip = 'error' | 'warning' | 'success' | 'info';

interface Props {
  /** Texto al pasar el mouse o al enfocar. Vacío = sin tooltip. */
  texto?: string;
  posicion?: PosicionTooltip;
  /** Color Ace (error/warning/success/info). Sin tono = negro. */
  tono?: TonoTooltip;
  /** true = el envoltorio ocupa todo el ancho (útil en Infobox). */
  bloque?: boolean;
  children: ReactNode;
}

/**
 * Tooltip al estilo Ace / Bootstrap 3: globo con flecha.
 * Envuelve un botón o un card y se abre al pasar el mouse o al Tab.
 */
export function Tooltip({ texto, posicion = 'top', tono, bloque = false, children }: Props) {
  const id = useId();
  const ancla = useRef<HTMLSpanElement>(null);
  const capa = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [estilo, setEstilo] = useState<CSSProperties>({ top: -9999, left: -9999 });

  useLayoutEffect(() => {
    if (!visible || !texto) return;
    const ubicar = () => {
      const r = ancla.current?.getBoundingClientRect();
      const c = capa.current;
      if (!r || !c) return;
      const ancho = c.offsetWidth;
      const alto = c.offsetHeight;
      const gap = 3;
      let top = 0;
      let left = 0;
      if (posicion === 'top') {
        top = r.top - alto - gap;
        left = r.left + r.width / 2 - ancho / 2;
      } else if (posicion === 'bottom') {
        top = r.bottom + gap;
        left = r.left + r.width / 2 - ancho / 2;
      } else if (posicion === 'left') {
        top = r.top + r.height / 2 - alto / 2;
        left = r.left - ancho - gap;
      } else {
        top = r.top + r.height / 2 - alto / 2;
        left = r.right + gap;
      }
      const vw = document.documentElement.clientWidth;
      left = Math.max(4, Math.min(left, vw - ancho - 4));
      top = Math.max(4, Math.min(top, window.innerHeight - alto - 4));
      setEstilo({ top, left });
    };
    ubicar();
    const cuadro = requestAnimationFrame(ubicar);
    window.addEventListener('scroll', ubicar, true);
    window.addEventListener('resize', ubicar);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener('scroll', ubicar, true);
      window.removeEventListener('resize', ubicar);
    };
  }, [visible, texto, posicion]);

  if (!texto) return <>{children}</>;

  return (
    <>
      <span
        ref={ancla}
        className={`tooltip-ancla${bloque ? ' tooltip-ancla-bloque' : ''}`}
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
        onFocusCapture={() => setVisible(true)}
        onBlurCapture={() => setVisible(false)}
      >
        {children}
      </span>
      {visible &&
        createPortal(
          <div
            ref={capa}
            id={id}
            role="tooltip"
            className={`tooltip ${posicion} in tooltip-ace${tono ? ` tooltip-${tono}` : ''}`}
            style={estilo}
          >
            <div className="tooltip-arrow" />
            <div className="tooltip-inner">{texto}</div>
          </div>,
          document.body,
        )}
    </>
  );
}
