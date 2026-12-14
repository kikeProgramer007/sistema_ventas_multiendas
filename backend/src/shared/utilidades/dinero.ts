import { z } from 'zod';

// Convierte un monto escrito ("10.5", "10.50", 10.5) a centavos (1050) sin errores de redondeo.
export function aCentavos(valor: string | number): number {
  const texto = String(valor).trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(texto)) throw new Error('Monto no válido');
  const [entero, decimales = ''] = texto.split('.');
  return Number(entero) * 100 + Number(decimales.padEnd(2, '0'));
}

// 1050 -> "10.50"
export function aMonto(centavos: number): string {
  const signo = centavos < 0 ? '-' : '';
  const abs = Math.abs(centavos);
  return `${signo}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

// Campo de formulario para montos: acepta "10.50" o 10.5 y entrega centavos.
export const montoSchema = (mensaje = 'Ingresa un monto válido (máximo 2 decimales)') =>
  z
    .union([z.string(), z.number()], { error: mensaje })
    .transform((valor, ctx) => {
      try {
        return aCentavos(valor);
      } catch {
        ctx.addIssue({ code: 'custom', message: mensaje });
        return z.NEVER;
      }
    });
