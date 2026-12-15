import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CapaFlotante } from './CapaFlotante';
import './selector-chips.css';

export interface OpcionChip {
  valor: string;
  /** Lo que se ve en la etiqueta y en la lista. */
  texto: string;
  /** Texto extra que también se busca (no se muestra). */
  busqueda?: string;
}

interface Props {
  id?: string;
  opciones: OpcionChip[] | undefined;
  valor: string[];
  onCambiar: (valores: string[]) => void;
  placeholder?: string;
  cargando?: boolean;
  /** Si devuelve un texto, la opción no se puede agregar y el texto explica por qué (ej. límite de largo). */
  bloqueo?: (opcion: OpcionChip) => string | undefined;
  /** Acción al final de la lista (ej. "+ Crear versión"). Recibe lo que se estaba buscando. */
  accion?: { texto: ReactNode; onElegir: (busqueda: string) => void };
  invalido?: boolean;
}

/** Sin tildes ni mayúsculas, para comparar lo que se escribe con las opciones. */
const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/**
 * Selección múltiple con etiquetas, al estilo "Chosen" / "Select2 multiple" de Ace: lo elegido queda
 * como etiquetas con ✖ dentro del campo, se escribe para filtrar (todas las palabras, en cualquier
 * orden: "volvo d13") y en la lista lo ya elegido aparece en gris. Sin jQuery.
 * Teclado: ↑ ↓ para moverse, Enter para agregar, Retroceso con el buscador vacío quita la última
 * etiqueta, Escape cierra.
 */
export function SelectorChips({ id, opciones = [], valor, onCambiar, placeholder = 'Elige…', cargando, bloqueo, accion, invalido }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [indice, setIndice] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const listaId = useId();

  const elegidos = useMemo(() => new Set(valor), [valor]);
  const porValor = useMemo(() => new Map(opciones.map((o) => [o.valor, o])), [opciones]);
  const visibles = useMemo(() => {
    const terminos = normalizar(texto).split(/\s+/).filter(Boolean);
    if (!terminos.length) return opciones;
    return opciones.filter((o) => {
      const donde = normalizar(`${o.texto} ${o.busqueda ?? ''}`);
      return terminos.every((t) => donde.includes(t));
    });
  }, [opciones, texto]);
  // Filas navegables: las opciones que se pueden agregar y, al final, la acción.
  const filas = visibles.length + (accion ? 1 : 0);

  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!caja.current?.contains(t) && !menu.current?.contains(t)) setAbierto(false);
    };
    document.addEventListener('mousedown', alClic);
    return () => document.removeEventListener('mousedown', alClic);
  }, [abierto]);

  const disponible = (o: OpcionChip) => !elegidos.has(o.valor) && !bloqueo?.(o);
  const agregar = (o: OpcionChip) => {
    if (!disponible(o)) return;
    onCambiar([...valor, o.valor]);
    setTexto('');
    setIndice(0);
    entrada.current?.focus();
  };
  const quitar = (v: string) => onCambiar(valor.filter((x) => x !== v));
  const elegirFila = (i: number) => {
    if (i < visibles.length) agregar(visibles[i]);
    else if (accion) {
      setAbierto(false);
      accion.onElegir(texto.trim());
    }
  };

  const teclas = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && abierto) {
      e.preventDefault(); // el modal de afuera ve defaultPrevented y no se cierra: solo se cierra la lista
      setAbierto(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!abierto) setAbierto(true);
      else setIndice((i) => Math.min(i + 1, filas - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndice((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault(); // no envía el formulario
      if (abierto && filas) elegirFila(indice);
    } else if (e.key === 'Backspace' && !texto && valor.length) {
      quitar(valor[valor.length - 1]);
    }
  };

  return (
    <div
      ref={caja}
      className={`selector-chips form-control${abierto ? ' abierto' : ''}${invalido ? ' invalido' : ''}`}
      onMouseDown={(e) => {
        // Clic en el espacio libre del campo: abre y enfoca el buscador.
        if (e.target === caja.current) {
          e.preventDefault();
          entrada.current?.focus();
          setAbierto(true);
        }
      }}
    >
      {valor.map((v) => {
        const o = porValor.get(v);
        return (
          <span key={v} className="selector-chip" title={o?.texto ?? v}>
            <span className="selector-chip-texto">{o?.texto ?? v}</span>
            <button type="button" className="selector-chip-quitar" aria-label={`Quitar ${o?.texto ?? v}`} onClick={() => quitar(v)}>
              <i className="ace-icon fa fa-times" aria-hidden="true" />
            </button>
          </span>
        );
      })}
      <input
        ref={entrada}
        id={id}
        className="selector-chips-entrada"
        role="combobox"
        aria-expanded={abierto}
        aria-controls={listaId}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={valor.length ? '' : placeholder}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setIndice(0);
          setAbierto(true);
        }}
        onFocus={() => setAbierto(true)}
        onKeyDown={teclas}
      />
      {abierto && (
        <CapaFlotante ancla={caja} refCapa={menu} mismoAncho className="dropdown-menu selector-chips-menu">
          <ul id={listaId} className="selector-chips-lista" role="listbox" aria-multiselectable="true">
            {cargando && (
              <li className="selector-chips-vacio">
                <i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…
              </li>
            )}
            {!cargando && !visibles.length && (
              <li className="selector-chips-vacio">{texto ? `Sin resultados para "${texto}"` : 'No hay opciones'}</li>
            )}
            {visibles.map((o, i) => {
              const elegido = elegidos.has(o.valor);
              const motivo = elegido ? 'Ya agregado' : bloqueo?.(o);
              return (
                <li
                  key={o.valor}
                  role="option"
                  aria-selected={elegido}
                  aria-disabled={!!motivo}
                  title={motivo}
                  className={`${motivo ? 'deshabilitado' : ''}${i === indice ? ' resaltado' : ''}`}
                  onMouseEnter={() => setIndice(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => agregar(o)}
                >
                  {elegido && <i className="ace-icon fa fa-check" aria-hidden="true" />} {o.texto}
                </li>
              );
            })}
            {accion && (
              <li
                role="option"
                aria-selected={false}
                className={`selector-chips-accion${indice === visibles.length ? ' resaltado' : ''}`}
                onMouseEnter={() => setIndice(visibles.length)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegirFila(visibles.length)}
              >
                {accion.texto}
              </li>
            )}
          </ul>
        </CapaFlotante>
      )}
    </div>
  );
}
