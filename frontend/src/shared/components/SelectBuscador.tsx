import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { normalizar } from '@/shared/utils/paginarLocal';
import { CapaFlotante } from './CapaFlotante';
import { Tooltip } from './Tooltip';

export interface OpcionSelect {
  id: number;
  texto: string;
  /** Texto secundario en gris (ej: teléfono, NIT). */
  detalle?: string;
}

interface Props {
  id?: string;
  /** id seleccionado; null = ninguno. */
  valor: number | null;
  onCambiar: (id: number | null, opcion: OpcionSelect | null) => void;
  /** Opciones. En modo local se filtran aquí; con `onBuscar` las filtra quien llama (ej: búsqueda en el servidor). */
  opciones: OpcionSelect[] | undefined;
  /** Búsqueda remota: recibe el texto escrito. */
  onBuscar?: (texto: string) => void;
  /** Texto a mostrar si el seleccionado no está en `opciones` (búsqueda remota). */
  textoSeleccionado?: string;
  placeholder?: string;
  cargando?: boolean;
  disabled?: boolean;
  invalido?: boolean;
  /** Muestra el botón "+" y la opción "Agregar «texto»". Recibe lo que se estaba buscando. */
  onAgregar?: (texto: string) => void;
  textoAgregar?: string;
  /** Muestra el texto del botón "+" (si no, solo el ícono con tooltip). */
  textoVisible?: boolean;
  /** Permite dejarlo vacío (muestra una ✕ para limpiar). */
  limpiable?: boolean;
}

// Select con buscador al estilo Select2/Chosen de Ace, sin jQuery.
// Flechas ↑ ↓ para moverse, Enter para elegir, Escape para cerrar.
export function SelectBuscador(props: Props) {
  const { valor, opciones = [], onBuscar, onAgregar } = props;
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [indice, setIndice] = useState(0);
  const contenedor = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const buscador = useRef<HTMLInputElement>(null);
  const listaId = useId();

  const visibles = useMemo(() => {
    if (onBuscar || !texto.trim()) return opciones;
    const t = normalizar(texto);
    return opciones.filter((o) => normalizar(`${o.texto} ${o.detalle ?? ''}`).includes(t));
  }, [opciones, texto, onBuscar]);

  const seleccionada = opciones.find((o) => o.id === valor);
  const etiqueta = seleccionada?.texto ?? (valor !== null ? props.textoSeleccionado : undefined);
  const ofrecerAgregar = Boolean(onAgregar && texto.trim() && !visibles.some((o) => normalizar(o.texto) === normalizar(texto)));
  const total = visibles.length + (ofrecerAgregar ? 1 : 0);

  // Cerrar al hacer clic fuera.
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!contenedor.current?.contains(t) && !menu.current?.contains(t)) setAbierto(false);
    };
    document.addEventListener('mousedown', alClic);
    return () => document.removeEventListener('mousedown', alClic);
  }, [abierto]);

  const abrir = () => {
    if (props.disabled) return;
    setAbierto(true);
    setTexto('');
    onBuscar?.('');
    setIndice(Math.max(0, opciones.findIndex((o) => o.id === valor)));
  };

  const elegir = (o: OpcionSelect) => {
    props.onCambiar(o.id, o);
    setAbierto(false);
  };

  const agregar = () => {
    setAbierto(false);
    onAgregar?.(texto.trim());
  };

  const alTeclear = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndice((i) => Math.min(i + 1, total - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIndice((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (indice < visibles.length) { const o = visibles[indice]; if (o) elegir(o); }
      else if (ofrecerAgregar) agregar();
    }
    if (e.key === 'Escape') { e.preventDefault(); setAbierto(false); }
    if (e.key === 'Tab') setAbierto(false);
  };

  return (
    <div className={`select-buscador${onAgregar ? ' con-agregar' : ''}${props.invalido ? ' invalido' : ''}`} ref={contenedor}>
      <div className="select-buscador-fila">
        <button
          ref={campo}
          id={props.id}
          type="button"
          className={`form-control select-buscador-campo${abierto ? ' abierto' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={abierto}
          aria-controls={listaId}
          disabled={props.disabled}
          onClick={() => (abierto ? setAbierto(false) : abrir())}
          onKeyDown={(e) => {
            if ((e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') && !abierto) { e.preventDefault(); abrir(); }
          }}
        >
          <span className={etiqueta ? 'select-buscador-valor' : 'select-buscador-placeholder'}>
            {props.cargando && !etiqueta ? 'Cargando…' : etiqueta ?? props.placeholder ?? 'Selecciona…'}
          </span>
          {props.limpiable && valor !== null && !props.disabled && (
            <span
              className="select-buscador-limpiar"
              role="button"
              aria-label="Quitar selección"
              onClick={(e) => { e.stopPropagation(); props.onCambiar(null, null); }}
            >
              ×
            </span>
          )}
          <i className={`ace-icon fa fa-caret-${abierto ? 'up' : 'down'}`} aria-hidden="true" />
        </button>
        {onAgregar && (
          <Tooltip texto={props.textoAgregar ?? 'Agregar nuevo'}>
            <button type="button" className="btn btn-sm btn-white btn-primary select-buscador-agregar"
              aria-label={props.textoAgregar ?? 'Agregar nuevo'} disabled={props.disabled} onClick={() => onAgregar('')}>
              <i className="ace-icon fa fa-plus" aria-hidden="true" />
              {props.textoVisible && <span className="hidden-xs"> {props.textoAgregar ?? 'Nuevo'}</span>}
            </button>
          </Tooltip>
        )}
      </div>

      {abierto && (
        <CapaFlotante ancla={campo} refCapa={menu} className="select-buscador-menu" mismoAncho>
          <div className="select-buscador-busqueda">
            <input
              ref={buscador}
              // autoFocus: el foco llega en el mismo render en que se abre (sin perder teclas).
              autoFocus
              className="form-control input-sm"
              aria-label="Buscar"
              aria-controls={listaId}
              autoComplete="off"
              value={texto}
              onChange={(e) => { setTexto(e.target.value); setIndice(0); onBuscar?.(e.target.value); }}
              onKeyDown={alTeclear}
            />
            <i className={`ace-icon fa ${props.cargando ? 'fa-spinner fa-spin' : 'fa-search'}`} aria-hidden="true" />
          </div>
          <ul id={listaId} role="listbox" className="select-buscador-lista">
            {visibles.length === 0 && !ofrecerAgregar && (
              <li className="sin-resultados">{props.cargando ? 'Buscando…' : 'Sin resultados'}</li>
            )}
            {visibles.map((o, i) => (
              <li key={o.id} role="option" aria-selected={o.id === valor}
                className={`${i === indice ? 'resaltado' : ''}${o.id === valor ? ' elegido' : ''}`}
                onMouseEnter={() => setIndice(i)} onMouseDown={(e) => { e.preventDefault(); elegir(o); }}>
                {o.texto}{o.detalle && <small> · {o.detalle}</small>}
              </li>
            ))}
            {ofrecerAgregar && (
              <li role="option" aria-selected={false} className={`opcion-agregar${indice === visibles.length ? ' resaltado' : ''}`}
                onMouseEnter={() => setIndice(visibles.length)} onMouseDown={(e) => { e.preventDefault(); agregar(); }}>
                <i className="ace-icon fa fa-plus" aria-hidden="true" /> Agregar «{texto.trim()}»
              </li>
            )}
          </ul>
        </CapaFlotante>
      )}
    </div>
  );
}
