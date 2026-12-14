import type { ReactNode } from 'react';
import { Tooltip, type TonoTooltip } from './Tooltip';

// Íconos de acción por fila, al estilo "action-buttons" de Ace.
interface Props {
  nombre: string;
  /** Ver la ficha (solo lectura). Va primero, como en Ace: ver, editar, eliminar. */
  onVer?: () => void;
  onEditar?: () => void;
  onEliminar?: () => void;
  deshabilitado?: boolean;
  /** Acciones adicionales (usar <BotonIcono />). */
  children?: ReactNode;
}

const TONO_POR_COLOR: Record<'blue' | 'red' | 'orange', TonoTooltip> = {
  blue: 'info',
  red: 'error',
  orange: 'warning',
};

export function BotonesFila({ nombre, onVer, onEditar, onEliminar, deshabilitado, children }: Props) {
  return (
    <div className="action-buttons">
      {onVer && <BotonIcono icono="search-plus" titulo="Ver" etiqueta={`Ver ${nombre}`} color="blue" onClick={onVer} deshabilitado={deshabilitado} />}
      {onEditar && <BotonIcono icono="pencil" titulo="Editar" etiqueta={`Editar ${nombre}`} color="blue" onClick={onEditar} deshabilitado={deshabilitado} />}
      {children}
      {onEliminar && <BotonIcono icono="trash-o" titulo="Eliminar" etiqueta={`Eliminar ${nombre}`} color="red" onClick={onEliminar} deshabilitado={deshabilitado} />}
    </div>
  );
}

interface PropsIcono {
  icono: string;
  /** Texto breve del tooltip (Ace). */
  titulo: string;
  /** aria-label completo; por defecto usa titulo. */
  etiqueta?: string;
  color?: 'blue' | 'red' | 'orange';
  onClick: () => void;
  deshabilitado?: boolean;
}

/** Acciones de tabla: tooltip a la izquierda (Ace), con tono según el color del ícono. */
export function BotonIcono({ icono, titulo, etiqueta, color = 'blue', onClick, deshabilitado }: PropsIcono) {
  return (
    <Tooltip texto={titulo} posicion="left" tono={TONO_POR_COLOR[color]}>
      <button type="button" className={`btn-icono ${color}`} aria-label={etiqueta ?? titulo} onClick={onClick} disabled={deshabilitado}>
        <i className={`ace-icon fa fa-${icono} bigger-130`} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
