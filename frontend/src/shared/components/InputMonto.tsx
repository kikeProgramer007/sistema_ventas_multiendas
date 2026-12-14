import type { InputHTMLAttributes, MouseEvent, FocusEvent } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode'>;

/**
 * Campo de monto (precio, descuento, efectivo…).
 * Al enfocar selecciona todo el valor para reemplazarlo al escribir, no concatenar.
 */
export function InputMonto({ onFocus, onMouseUp, ...rest }: Props) {
  return (
    <input
      type="text"
      inputMode="decimal"
      {...rest}
      onFocus={(e: FocusEvent<HTMLInputElement>) => {
        e.currentTarget.select();
        onFocus?.(e);
      }}
      onMouseUp={(e: MouseEvent<HTMLInputElement>) => {
        // Evita que el clic quite la selección y deje el cursor al final.
        e.preventDefault();
        onMouseUp?.(e);
      }}
    />
  );
}
