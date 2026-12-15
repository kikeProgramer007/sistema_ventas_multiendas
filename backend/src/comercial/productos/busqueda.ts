import type { Prisma } from '../../generated/prisma/client.js';
import type { ProductoConFicha, Rubro } from '../../rubros/index.js';

/**
 * Búsqueda de productos por texto. Es la ÚNICA implementación: la usan la caja, las compras,
 * las cotizaciones y el listado de Productos.
 *
 * Busca en código y nombre, más lo que agregue el rubro activo (nombre genérico en Farmacia;
 * parte, OEM, marca, equivalentes y vehículos en Repuestos). Las condiciones de un rubro solo
 * se ejecutan en las tiendas de ese rubro.
 */
export function filtroTextoProducto(q: string, rubro: Rubro): Prisma.ProductoWhereInput {
  return { OR: [{ codigo: { contains: q } }, { descripcion: { contains: q } }, ...rubro.filtrosBusqueda(q)] };
}

/** Productos activos que coinciden con el texto. */
export function filtroBusquedaProducto(q: string, rubro: Rubro): Prisma.ProductoWhereInput {
  return { activo: true, ...filtroTextoProducto(q, rubro) };
}

// Cuántos candidatos se traen de la base antes de ordenar por relevancia y recortar.
export const CANDIDATOS_BUSQUEDA = 200;

const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

const palabras = (t: string) => t.split(/[\s\-/(),.]+/);

/**
 * Qué tan bien coincide un producto con lo escrito (menor = mejor):
 * 0 código exacto · 1 el nombre empieza con el texto · 2 alguna palabra del nombre empieza con el texto
 * 3 el texto del rubro (genérico, parte, OEM) empieza con el texto · 4 el texto está dentro del nombre
 * o del texto del rubro · 5 resto (ej. solo coincide por vehículo o código equivalente).
 */
export function relevanciaProducto(p: { codigo: string; descripcion: string }, secundario: string, q: string): number {
  const texto = normalizar(q);
  const nombre = normalizar(p.descripcion);
  const otro = normalizar(secundario);
  if (p.codigo === q.trim()) return 0;
  if (nombre.startsWith(texto)) return 1;
  if (palabras(nombre).some((palabra) => palabra.startsWith(texto))) return 2;
  if (otro.startsWith(texto) || palabras(otro).some((palabra) => palabra.startsWith(texto))) return 3;
  if (nombre.includes(texto) || otro.includes(texto)) return 4;
  return 5;
}

/** Compara dos productos por relevancia y, a igual relevancia, por nombre (sin importar mayúsculas). */
export function compararRelevancia<T extends ProductoConFicha>(q: string, rubro: Rubro) {
  const nivel = (p: T) => relevanciaProducto(p, rubro.textoRelevancia(p), q);
  return (a: T, b: T) => nivel(a) - nivel(b) || a.descripcion.localeCompare(b.descripcion, 'es', { sensitivity: 'base' });
}
