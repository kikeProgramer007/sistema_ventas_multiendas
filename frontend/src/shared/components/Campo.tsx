import type { ReactNode } from 'react';

// Etiqueta + control + mensaje de error, con el estilo de formularios de Ace.
interface Props {
  id: string;
  etiqueta: ReactNode;
  error?: string;
  /** Texto de ayuda debajo del control (se oculta mientras hay un error). */
  ayuda?: ReactNode;
  children: ReactNode;
}

export function Campo({ id, etiqueta, error, ayuda, children }: Props) {
  return (
    <div className={`form-group form-group-sm${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>{etiqueta}</label>
      {children}
      {ayuda && !error && <span className="help-block">{ayuda}</span>}
      {error && (
        <span className="help-block" id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
