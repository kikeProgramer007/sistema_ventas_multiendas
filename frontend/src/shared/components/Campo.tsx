import type { ReactNode } from 'react';

// Etiqueta + control + mensaje de error, con el estilo de formularios de Ace.
interface Props {
  id: string;
  etiqueta: ReactNode;
  error?: string;
  children: ReactNode;
}

export function Campo({ id, etiqueta, error, children }: Props) {
  return (
    <div className={`form-group form-group-sm${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>{etiqueta}</label>
      {children}
      {error && (
        <span className="help-block" id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
