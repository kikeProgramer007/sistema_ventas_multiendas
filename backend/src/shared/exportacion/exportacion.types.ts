import { z } from 'zod';

/** ?formato=pdf | excel en los endpoints /exportar. */
export const formatoSchema = z.enum(['pdf', 'excel'], { error: 'Formato no válido: usa pdf o excel' });
export type Formato = z.infer<typeof formatoSchema>;

/** Tope de filas por documento (evita archivos enormes por error). */
export const MAXIMO_FILAS = 10_000;

export type Celda = string | number | Date | null;

export interface ColumnaExport {
  titulo: string;
  /** Ancho relativo (en Excel equivale a caracteres; en el PDF se reparte proporcionalmente). */
  ancho: number;
  /** texto (predeterminado) | entero | dinero (2 decimales) | fecha | fechaHora */
  tipo?: 'texto' | 'entero' | 'dinero' | 'fecha' | 'fechaHora';
  /** Alineación en el Excel (predeterminada: números a la derecha, fechas al centro, texto a la izquierda). */
  alinear?: 'left' | 'center' | 'right';
}

export interface FiltroAplicado {
  etiqueta: string;
  valor: string;
}

/** Lo que cada pantalla arma para exportar: el servicio agrega logo, datos de la farmacia, usuario y fecha. */
export interface Exportable {
  titulo: string;
  /** Nombre base del archivo, sin extensión (ej: "ventas"). Se le agrega la fecha. */
  archivo: string;
  columnas: ColumnaExport[];
  filas: Celda[][];
  filtros: FiltroAplicado[];
  /** Indicadores que van debajo de los filtros (ej: Total vendido). */
  resumen?: FiltroAplicado[];
  /** Fila de totales al final de la tabla. */
  pie?: Celda[];
  /** Resalta filas (ej: ventas anuladas en gris, vencidos en rojo). */
  resaltar?: (fila: Celda[]) => 'rojo' | 'naranja' | 'gris' | undefined;
  /** Hoja horizontal en el PDF (muchas columnas). */
  horizontal?: boolean;
  /** true si se recortó en MAXIMO_FILAS. */
  recortado?: boolean;
}

/** Agrega un filtro solo si tiene valor (los "Todos" no se listan). */
export function filtro(lista: FiltroAplicado[], etiqueta: string, valor: string | null | undefined) {
  if (valor) lista.push({ etiqueta, valor });
  return lista;
}

/** "2026-11-05" -> "05/11/2026". */
export function fechaTexto(iso: string) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/** Texto del período: "01/11/2026 al 30/11/2026", "desde 01/11/2026", "hasta …" o null. */
export function periodoTexto(desde?: string, hasta?: string) {
  if (desde && hasta) return desde === hasta ? fechaTexto(desde) : `${fechaTexto(desde)} al ${fechaTexto(hasta)}`;
  if (desde) return `desde ${fechaTexto(desde)}`;
  if (hasta) return `hasta ${fechaTexto(hasta)}`;
  return null;
}

/** "yyyy-mm-dd" (fecha sin hora) -> Date a mediodía, para que no cambie de día por la zona horaria. */
export function fechaDeIso(iso: string | null) {
  return iso ? new Date(`${iso}T12:00:00`) : null;
}
