import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

const MARGEN = 4;

interface Props {
  /** Elemento junto al que se abre (el campo). */
  ancla: RefObject<HTMLElement | null>;
  /** Para saber si un clic cayó dentro de la capa. */
  refCapa?: RefObject<HTMLDivElement | null>;
  className?: string;
  /** true = mismo ancho que el campo; false = al menos ese ancho (crece con el contenido). */
  mismoAncho?: boolean;
  children: ReactNode;
}

/**
 * Lista o panel desplegable que se dibuja en <body>, encima de todo: no lo cortan los modales
 * ni las tablas con scroll. Se abre hacia abajo y, si no entra, hacia arriba; nunca sale de la pantalla.
 */
export function CapaFlotante({ ancla, refCapa, className = '', mismoAncho = false, children }: Props) {
  const propia = useRef<HTMLDivElement>(null);
  const capa = refCapa ?? propia;
  const [estilo, setEstilo] = useState<CSSProperties>({ top: -9999, left: -9999, visibility: 'hidden' });

  useLayoutEffect(() => {
    const ubicar = () => {
      const r = ancla.current?.getBoundingClientRect();
      const c = capa.current;
      if (!r || !c) return;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const ancho = mismoAncho ? r.width : Math.max(r.width, c.offsetWidth);
      const alto = c.scrollHeight;
      const abajo = vh - r.bottom - MARGEN * 2;
      const arriba = r.top - MARGEN * 2;
      const haciaArriba = alto > abajo && arriba > abajo;
      const maximo = haciaArriba ? arriba : abajo;
      const visible = Math.min(alto, maximo);
      setEstilo({
        top: haciaArriba ? r.top - visible - 2 : r.bottom + 2,
        left: Math.max(MARGEN, Math.min(r.left, vw - ancho - MARGEN)),
        ...(mismoAncho ? { width: r.width } : { minWidth: r.width }),
        maxHeight: maximo,
      });
    };
    ubicar();
    const observador = new ResizeObserver(ubicar);
    if (capa.current) observador.observe(capa.current);
    // El campo también puede cambiar de alto (ej. etiquetas que pasan a otra línea).
    if (ancla.current) observador.observe(ancla.current);
    window.addEventListener('scroll', ubicar, true);
    window.addEventListener('resize', ubicar);
    return () => {
      observador.disconnect();
      window.removeEventListener('scroll', ubicar, true);
      window.removeEventListener('resize', ubicar);
    };
  }, [ancla, capa, mismoAncho]);

  return createPortal(
    <div className="pharmacy-app tema-compacto capa-flotante-raiz">
      <div ref={capa} className={`capa-flotante ${className}`} style={estilo}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
