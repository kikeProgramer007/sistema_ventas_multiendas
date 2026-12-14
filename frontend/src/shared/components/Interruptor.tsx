import type { ComponentPropsWithRef } from 'react';

// Interruptor on/off de Ace (ace-switch). Compatible con register() de react-hook-form.
type Props = Omit<ComponentPropsWithRef<'input'>, 'type'> & { etiqueta: string };

export function Interruptor({ etiqueta, id, className = '', ...props }: Props) {
  return (
    <label className="interruptor" htmlFor={id}>
      <input id={id} type="checkbox" className={`ace ace-switch ace-switch-6 ${className}`} {...props} />
      <span className="lbl" /> <span className="interruptor-texto">{etiqueta}</span>
    </label>
  );
}
