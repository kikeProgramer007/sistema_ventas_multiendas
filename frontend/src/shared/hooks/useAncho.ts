import { useEffect, useRef, useState } from 'react';

// Mide el ancho de un elemento y se actualiza al cambiar el tamaño de la ventana (para gráficos SVG).
export function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observador = new ResizeObserver(([entrada]) => setAncho(Math.floor(entrada.contentRect.width)));
    observador.observe(ref.current);
    return () => observador.disconnect();
  }, []);
  return [ref, ancho] as const;
}
