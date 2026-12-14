import type { Orden } from '@/shared/api/types';

/** Valor por el que se ordena una fila en el navegador (null o vacío van siempre al final). */
export type ValorOrden = string | number | Date | boolean | null | undefined;

const textos = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

/** Compara dos valores: textos sin importar mayúsculas ni acentos ("Bagó" junto a "Bago"), números y fechas por su valor. */
export function compararValores(a: ValorOrden, b: ValorOrden): number {
  const vacioA = a === null || a === undefined || a === '';
  const vacioB = b === null || b === undefined || b === '';
  if (vacioA || vacioB) return vacioA === vacioB ? 0 : vacioA ? 1 : -1;
  if (typeof a === 'string' && typeof b === 'string') return textos.compare(a, b);
  const na = a instanceof Date ? a.getTime() : Number(a);
  const nb = b instanceof Date ? b.getTime() : Number(b);
  return na - nb;
}

/**
 * Ordena una copia de `filas` según `orden`. `valor(fila, campo)` dice qué valor usar para cada columna.
 * Los vacíos quedan al final en ambas direcciones; el orden es estable.
 */
export function ordenarFilas<T>(filas: readonly T[], orden: Orden | null | undefined, valor: (fila: T, campo: string) => ValorOrden): T[] {
  if (!orden) return [...filas];
  const signo = orden.dir === 'asc' ? 1 : -1;
  return filas
    .map((fila, i) => ({ fila, i, v: valor(fila, orden.campo) }))
    .sort((x, y) => {
      const vacioX = x.v === null || x.v === undefined || x.v === '';
      const vacioY = y.v === null || y.v === undefined || y.v === '';
      if (vacioX !== vacioY) return vacioX ? 1 : -1;
      return compararValores(x.v, y.v) * signo || x.i - y.i;
    })
    .map((x) => x.fila);
}

/** Cambia el orden al hacer clic en un encabezado: ascendente, luego descendente. */
export function siguienteOrden(actual: Orden | null, campo: string): Orden {
  return actual?.campo === campo ? { campo, dir: actual.dir === 'asc' ? 'desc' : 'asc' } : { campo, dir: 'asc' };
}
