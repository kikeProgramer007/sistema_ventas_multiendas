// Dinero en centavos (enteros) para no tener errores de redondeo: 10.50 -> 1050.

/** "10.5" -> 1050. Devuelve null si el texto no es un monto válido. */
export function aCentavos(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  if (limpio === '') return 0;
  if (!/^\d{1,8}(\.\d{0,2})?$/.test(limpio)) return null;
  const [entero, decimales = ''] = limpio.split('.');
  return Number(entero) * 100 + Number(decimales.padEnd(2, '0'));
}

/** 1050 -> "10.50" */
export function aMonto(centavos: number): string {
  const signo = centavos < 0 ? '-' : '';
  const abs = Math.abs(centavos);
  return `${signo}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
