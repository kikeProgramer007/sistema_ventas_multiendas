// Períodos rápidos del reporte de ventas (fechas "aaaa-mm-dd" en hora local).
export type Periodo = 'hoy' | '7dias' | '30dias' | 'mes' | 'rango';

export const NOMBRES_PERIODO: Record<Periodo, string> = {
  hoy: 'Hoy',
  '7dias': '7 días',
  '30dias': '30 días',
  mes: 'Este mes',
  rango: 'Rango',
};

const iso = (d: Date) => d.toLocaleDateString('en-CA');

export function fechasDe(periodo: Exclude<Periodo, 'rango'>): { desde: string; hasta: string } {
  const hoy = new Date();
  const hace = (dias: number) => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - dias);
  switch (periodo) {
    case 'hoy':
      return { desde: iso(hoy), hasta: iso(hoy) };
    case '7dias':
      return { desde: iso(hace(6)), hasta: iso(hoy) };
    case '30dias':
      return { desde: iso(hace(29)), hasta: iso(hoy) };
    case 'mes':
      return { desde: iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta: iso(hoy) };
  }
}

/** "2026-11-28" -> "28/11" */
export const diaCorto = (fecha: string) => `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;
/** "2026-11-28" -> "28/11/2026" */
export const diaLargo = (fecha: string) => `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}/${fecha.slice(0, 4)}`;
