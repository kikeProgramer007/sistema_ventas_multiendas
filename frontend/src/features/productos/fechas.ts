export function hoyISO(): string {
  return new Date().toLocaleDateString('en-CA'); // "aaaa-mm-dd" en hora local
}

/** "2026-12-10" -> "10/12/2026" */
export function formatearFecha(fecha: string): string {
  const [a, m, d] = fecha.split('-');
  return `${d}/${m}/${a}`;
}

/** "2026-12-10" -> "10/12/26" (para celular) */
export function formatearFechaCorta(fecha: string): string {
  const [a, m, d] = fecha.split('-');
  return `${d}/${m}/${a.slice(2)}`;
}

/**
 * Stock en unidades expresado como el usuario lo piensa: "3 CJ + 4 u." si el envase trae
 * varias unidades; si no, solo el número.
 */
export function textoStock(unidades: number, porEnvase: number, envase = 'env.'): string {
  if (porEnvase <= 1) return String(unidades);
  const enteros = Math.floor(unidades / porEnvase);
  const sueltas = unidades % porEnvase;
  if (enteros === 0) return `${sueltas} u.`;
  return sueltas ? `${enteros} ${envase} + ${sueltas} u.` : `${enteros} ${envase}`;
}
