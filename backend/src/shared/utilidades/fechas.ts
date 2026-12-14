// Las fechas sin hora (vencimientos) se guardan como medianoche UTC: "2026-12-10T00:00:00Z".
// Estas funciones calculan "hoy" según la hora local del servidor (la PC de la farmacia).

/** Hoy como "aaaa-mm-dd" en la zona horaria del servidor. */
export function hoyLocal(): string {
  return new Date().toLocaleDateString('en-CA');
}

/** Convierte "aaaa-mm-dd" a la fecha guardada en la base. */
export function fechaADate(fecha: string): Date {
  return new Date(`${fecha}T00:00:00.000Z`);
}

/** Hoy + N días, como fecha de la base. */
export function enDias(dias: number): Date {
  const fecha = fechaADate(hoyLocal());
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha;
}
