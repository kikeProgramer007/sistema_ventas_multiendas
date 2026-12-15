import { useState } from 'react';

export type ModoProductos = 'buscador' | 'catalogo';

const MODOS = [
  { id: 'buscador', texto: 'Buscador', icono: 'search' },
  { id: 'catalogo', texto: 'Catálogo', icono: 'th-large' },
] as const;

/** Buscador o catálogo con fotos; cada pantalla recuerda en este equipo cuál usó por última vez. */
export function useModoProductos(clave: string, alCambiar?: () => void) {
  const [modo, setModo] = useState<ModoProductos>(() => (localStorage.getItem(clave) === 'catalogo' ? 'catalogo' : 'buscador'));
  const elegir = (m: ModoProductos) => {
    localStorage.setItem(clave, m);
    setModo(m);
    alCambiar?.();
  };
  return [modo, elegir] as const;
}

/** Botones "Buscador | Catálogo" del encabezado de la tarjeta de productos. */
export function BotonesModo({ modo, onElegir }: { modo: ModoProductos; onElegir: (m: ModoProductos) => void }) {
  return (
    <div className="btn-group modo-productos" role="group" aria-label="Cómo agregar productos">
      {MODOS.map((m) => (
        <button
          key={m.id}
          type="button"
          className={`btn btn-xs ${modo === m.id ? 'btn-primary' : 'btn-white btn-default'}`}
          aria-pressed={modo === m.id}
          onClick={() => onElegir(m.id)}
        >
          <i className={`ace-icon fa fa-${m.icono}`} aria-hidden="true" /> {m.texto}
        </button>
      ))}
    </div>
  );
}
