/** "2026-11-28T19:12:01Z" -> "28/11/2026 15:12" en la hora local de la PC. */
export function formatearFechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** "2026-11-28T19:12:01Z" -> "28/11/2026". */
export function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Hoy como "aaaa-mm-dd" en hora local. */
export const hoyISO = () => new Date().toLocaleDateString('en-CA');

/** Primer día del mes actual como "aaaa-mm-dd". */
export function inicioDeMesISO(): string {
  const hoy = new Date();
  return new Date(hoy.getFullYear(), hoy.getMonth(), 1).toLocaleDateString('en-CA');
}

/** Versión corta para celular: "28/11 15:12". */
export function formatearFechaHoraCorta(iso: string): string {
  return new Date(iso).toLocaleString('es-BO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
}
