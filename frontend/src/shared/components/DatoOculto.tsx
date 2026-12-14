import { useState, type ReactNode } from 'react';

interface Props {
  /** Valor a ocultar (serial, código de equipo…). */
  valor: string;
  /** Qué es, para el lector de pantalla y el tooltip (ej: "serial"). */
  nombre: string;
  /** Cómo se muestra cuando está visible; por defecto el valor en <code>. */
  children?: ReactNode;
}

/** Puntos en lugar de letras y números; los guiones se mantienen para que se vea el formato. */
function enmascarar(valor: string): string {
  return valor.replace(/[^-\s]/g, '•');
}

/**
 * Dato sensible oculto como una contraseña: se ve con puntos y el ícono del ojo lo muestra u oculta.
 * Empieza siempre oculto.
 */
export function DatoOculto({ valor, nombre, children }: Props) {
  const [visible, setVisible] = useState(false);
  const accion = visible ? `Ocultar ${nombre}` : `Mostrar ${nombre}`;
  return (
    <span className="dato-oculto">
      {visible ? (children ?? <code>{valor}</code>) : <code className="dato-oculto-puntos" aria-label={`${nombre} oculto`}>{enmascarar(valor)}</code>}
      <button type="button" className="btn-ojo" onClick={() => setVisible((v) => !v)} aria-label={accion} aria-pressed={visible} title={accion}>
        <i className={`ace-icon fa ${visible ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true" />
      </button>
    </span>
  );
}
