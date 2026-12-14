import { useState, type ReactNode } from 'react';
import { Tooltip } from './Tooltip';

export interface NodoArbol {
  id: string;
  etiqueta: ReactNode;
  /** Monto u otro valor, alineado a la derecha. */
  valor?: ReactNode;
  /** titulo: INGRESOS/EGRESOS (negrita) · total: fila resaltada · referencia: en gris (no suma) · negativo: en rojo. */
  tono?: 'titulo' | 'total' | 'referencia' | 'negativo';
  /** Ícono de Font Awesome para la hoja (sin "fa-"). */
  icono?: string;
  hijos?: NodoArbol[];
  /** Empieza plegado (ej: un detalle opcional). */
  plegado?: boolean;
  /** Texto de ayuda (ícono ⓘ con tooltip). */
  ayuda?: string;
  /** Si viene, el valor es un enlace que abre su detalle (ej: la lista de ventas). */
  onVerDetalle?: () => void;
}

/**
 * Árbol con el estilo del Treeview de Ace (líneas punteadas, ⊞ / ⊟ para plegar),
 * con una columna de valores alineada a la derecha.
 */
export function Arbol({ nodos, className = '' }: { nodos: NodoArbol[]; className?: string }) {
  return (
    <ul className={`arbol ${className}`} role="tree">
      {nodos.map((n) => (
        <Rama key={n.id} nodo={n} nivel={1} />
      ))}
    </ul>
  );
}

function Rama({ nodo, nivel }: { nodo: NodoArbol; nivel: number }) {
  const [abierto, setAbierto] = useState(!nodo.plegado);
  const conHijos = !!nodo.hijos?.length;
  return (
    <li className={`arbol-nodo${nodo.tono ? ` arbol-${nodo.tono}` : ''}`} role="treeitem" aria-level={nivel} aria-expanded={conHijos ? abierto : undefined}>
      <div className="arbol-fila">
        {conHijos ? (
          <button type="button" className="arbol-toggle" onClick={() => setAbierto((v) => !v)} aria-label={abierto ? 'Plegar' : 'Desplegar'}>
            <i className={`ace-icon fa fa-${abierto ? 'minus' : 'plus'}-square-o`} aria-hidden="true" />
          </button>
        ) : (
          <span className="arbol-hoja" aria-hidden="true">{nodo.icono && <i className={`ace-icon fa fa-${nodo.icono}`} />}</span>
        )}
        <span className="arbol-etiqueta" onClick={conHijos ? () => setAbierto((v) => !v) : undefined}>
          {nodo.etiqueta}
          {nodo.ayuda && (
            <Tooltip texto={nodo.ayuda}>
              <i className="ace-icon fa fa-info-circle arbol-ayuda" aria-label={nodo.ayuda} tabIndex={0} />
            </Tooltip>
          )}
        </span>
        {nodo.valor !== undefined &&
          (nodo.onVerDetalle ? (
            <button type="button" className="arbol-valor arbol-valor-enlace" onClick={nodo.onVerDetalle} title="Ver el detalle">
              {nodo.valor}
            </button>
          ) : (
            <span className="arbol-valor">{nodo.valor}</span>
          ))}
      </div>
      {conHijos && abierto && (
        <ul className="arbol-hijos" role="group">
          {nodo.hijos!.map((h) => (
            <Rama key={h.id} nodo={h} nivel={nivel + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}
