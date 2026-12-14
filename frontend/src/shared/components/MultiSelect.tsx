import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CapaFlotante } from './CapaFlotante';

export interface OpcionMulti<V extends string | number> {
  valor: V;
  texto: string;
  /** Texto secundario en gris (ej: abreviatura). */
  detalle?: string;
}

interface Props<V extends string | number> {
  id?: string;
  opciones: OpcionMulti<V>[] | undefined;
  valor: V[];
  onCambiar: (valores: V[]) => void;
  /** Texto cuando no hay nada elegido (= sin filtro). */
  placeholder?: string;
  /** Buscador arriba de la lista (por defecto, con más de 6 opciones). */
  buscador?: boolean;
  cargando?: boolean;
}

/**
 * Selección múltiple al estilo "Bootstrap Multiselect" de Ace: botón con lo elegido,
 * buscador con ✕, casillas y los elegidos resaltados. Sin jQuery.
 * Teclado: ↑ ↓ para moverse, Espacio o Enter para marcar, Escape para cerrar.
 */
export function MultiSelect<V extends string | number>({ id, opciones = [], valor, onCambiar, placeholder = 'Todos', buscador, cargando }: Props<V>) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [indice, setIndice] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const campoBuscar = useRef<HTMLInputElement>(null);
  const listaId = useId();
  const conBuscador = buscador ?? opciones.length > 6;

  const elegidos = useMemo(() => new Set(valor), [valor]);
  const visibles = useMemo(() => {
    const t = texto.trim().toLowerCase();
    return t ? opciones.filter((o) => `${o.texto} ${o.detalle ?? ''}`.toLowerCase().includes(t)) : opciones;
  }, [opciones, texto]);

  // Cierra al hacer clic afuera.
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!caja.current?.contains(t) && !menu.current?.contains(t)) setAbierto(false);
    };
    document.addEventListener('mousedown', alClic);
    return () => document.removeEventListener('mousedown', alClic);
  }, [abierto]);

  const abrir = () => {
    setAbierto(true);
    setTexto('');
    setIndice(0);
    setTimeout(() => campoBuscar.current?.focus(), 0);
  };

  const alternar = (v: V) => onCambiar(elegidos.has(v) ? valor.filter((x) => x !== v) : opciones.filter((o) => o.valor === v || elegidos.has(o.valor)).map((o) => o.valor));

  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return setAbierto(false);
    if (e.key === 'Tab' && abierto) {
      setAbierto(false);
      boton.current?.focus();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!abierto) return abrir();
      setIndice((i) => Math.min(i + 1, visibles.length - 1));
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndice((i) => Math.max(i - 1, 0));
    }
    if ((e.key === 'Enter' || (e.key === ' ' && !(e.target instanceof HTMLInputElement))) && abierto && visibles[indice]) {
      e.preventDefault();
      alternar(visibles[indice].valor);
    }
  };

  const seleccion = opciones.filter((o) => elegidos.has(o.valor));
  const resumen =
    seleccion.length === 0 ? placeholder
    : seleccion.length === opciones.length && opciones.length > 1 ? 'Todos'
    : seleccion.length <= 2 ? seleccion.map((o) => o.texto).join(', ')
    : `${seleccion.length} elegidos`;

  return (
    <div ref={caja} className={`multiselect btn-group${abierto ? ' open' : ''}`} onKeyDown={teclas}>
      <button
        ref={boton}
        id={id}
        type="button"
        className={`multiselect-boton form-control input-sm${seleccion.length ? ' con-valor' : ''}`}
        title={seleccion.map((o) => o.texto).join(', ') || placeholder}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={listaId}
        onClick={() => (abierto ? setAbierto(false) : abrir())}
      >
        <span className="multiselect-texto">{resumen}</span>
        <i className="ace-icon fa fa-caret-down" aria-hidden="true" />
      </button>
      {abierto && (
        <CapaFlotante ancla={boton} refCapa={menu} className="dropdown-menu multiselect-menu">
          {conBuscador && (
            <div className="multiselect-buscar">
              <i className="fa fa-search" aria-hidden="true" />
              <input
                ref={campoBuscar}
                placeholder="Buscar…"
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                  setIndice(0);
                }}
                aria-label="Buscar en la lista"
              />
              {texto && (
                <button type="button" className="multiselect-buscar-limpiar" title="Limpiar búsqueda" aria-label="Limpiar búsqueda" onClick={() => { setTexto(''); campoBuscar.current?.focus(); }}>
                  <i className="fa fa-times-circle" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          <div className="multiselect-acciones">
            <button type="button" className="btn btn-link btn-xs" onClick={() => onCambiar(Array.from(new Set([...valor, ...visibles.map((o) => o.valor)])))}>
              Marcar {texto ? 'los encontrados' : 'todos'}
            </button>
            <button type="button" className="btn btn-link btn-xs" disabled={!valor.length} onClick={() => onCambiar([])}>
              Quitar selección
            </button>
          </div>
          <ul id={listaId} className="multiselect-lista" role="listbox" aria-multiselectable="true">
            {cargando && <li className="multiselect-vacio"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…</li>}
            {!cargando && visibles.length === 0 && <li className="multiselect-vacio">Sin resultados</li>}
            {visibles.map((o, i) => (
              <li
                key={String(o.valor)}
                role="option"
                aria-selected={elegidos.has(o.valor)}
                className={`${elegidos.has(o.valor) ? 'activo' : ''}${i === indice ? ' resaltado' : ''}`}
                onMouseEnter={() => setIndice(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => alternar(o.valor)}
              >
                <span className="multiselect-check" aria-hidden="true">{elegidos.has(o.valor) && <i className="fa fa-check" />}</span>
                <span className="multiselect-opcion">{o.texto}</span>
                {o.detalle && <small className="multiselect-detalle">{o.detalle}</small>}
              </li>
            ))}
          </ul>
        </CapaFlotante>
      )}
    </div>
  );
}
