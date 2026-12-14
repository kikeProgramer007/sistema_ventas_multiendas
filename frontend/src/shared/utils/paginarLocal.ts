import type { Paginado, ParametrosListado } from '@/shared/api/types';
import { ordenarFilas, type ValorOrden } from './ordenar';

// Pagina, filtra y ordena en el navegador listas cortas que el backend entrega completas (catálogos).
// `valorOrden(item, campo)` da el valor de cada columna ordenable (ver Columna.valorOrden).
export function paginarLocal<T>(
  items: T[] | undefined,
  { q, pagina, porPagina, orden, dir }: ParametrosListado,
  textoBuscable: (item: T) => string,
  valorOrden?: (item: T, campo: string) => ValorOrden,
): Paginado<T> | undefined {
  if (!items) return undefined;
  const termino = normalizar(q);
  const filtrados = termino ? items.filter((i) => normalizar(textoBuscable(i)).includes(termino)) : items;
  const ordenados = orden && dir && valorOrden ? ordenarFilas(filtrados, { campo: orden, dir }, valorOrden) : filtrados;
  const paginas = Math.max(1, Math.ceil(ordenados.length / porPagina));
  const actual = Math.min(pagina, paginas);
  return {
    datos: ordenados.slice((actual - 1) * porPagina, actual * porPagina),
    total: ordenados.length,
    pagina: actual,
    porPagina,
    paginas,
  };
}

// Ignora mayúsculas y acentos: "analgesicos" encuentra "Analgésicos".
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
