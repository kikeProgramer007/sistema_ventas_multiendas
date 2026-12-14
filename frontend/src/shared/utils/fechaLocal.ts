// Fechas en hora local con formato boliviano (dd/mm/aaaa). Las usan los selectores de fecha.

export const dos = (n: number) => String(n).padStart(2, '0');

/** Fecha local → "2026-11-29". */
export function isoDeFecha(d: Date): string {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}
/** "2026-11-29" → fecha local (sin el desfase de zona horaria de new Date("2026-11-29")). */
export function fechaDeIso(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}
/** "2026-11-29" → "29/11/2026" */
export function textoDeIso(iso: string): string {
  const f = fechaDeIso(iso);
  return f ? `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()}` : '';
}
/** Acepta "29/11/2026", "29-11-2026", "29.11.26" o "29112026". "" si está vacío, null si no es una fecha. */
export function isoDeTexto(texto: string): string | null {
  const t = texto.trim();
  if (!t) return '';
  const m = /^(\d{1,2})[/\-. ]?(\d{1,2})[/\-. ]?(\d{2}|\d{4})$/.exec(t);
  if (!m) return null;
  const anio = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const f = new Date(anio, Number(m[2]) - 1, Number(m[1]));
  return f.getDate() === Number(m[1]) && f.getMonth() === Number(m[2]) - 1 ? isoDeFecha(f) : null;
}
export const dentro = (iso: string, min?: string, max?: string) => (!min || iso >= min) && (!max || iso <= max);
