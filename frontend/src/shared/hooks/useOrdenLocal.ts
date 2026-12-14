import { useState } from 'react';
import type { Orden } from '@/shared/api/types';
import { ordenarFilas, siguienteOrden, type ValorOrden } from '@/shared/utils/ordenar';

/**
 * Orden por columna de una tabla cuyos datos ya están completos en el navegador (ej: reportes).
 * `valores` dice, para cada columna ordenable, qué valor usar de la fila.
 *
 *   const tabla = useOrdenLocal(data?.vendedores, { nombre: (v) => v.nombre, total: (v) => v.totalCentavos });
 *   <ThOrdenable campo="nombre" orden={tabla.orden} onOrdenar={tabla.ordenar}>Vendedor</ThOrdenable>
 *   {tabla.filas.map(...)}
 */
export function useOrdenLocal<T>(filas: readonly T[] | undefined, valores: Record<string, (fila: T) => ValorOrden>, inicial: Orden | null = null) {
  const [orden, setOrden] = useState<Orden | null>(inicial);
  return {
    filas: filas ? ordenarFilas(filas, orden, (fila, campo) => valores[campo]?.(fila)) : [],
    orden,
    ordenar: (campo: string) => setOrden((actual) => siguienteOrden(actual, campo)),
  };
}
