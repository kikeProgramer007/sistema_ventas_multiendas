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
  const condicion = (t: string): Prisma.ProductoWhereInput => ({
    OR: [{ codigo: { contains: t } }, { descripcion: { contains: t } }, ...rubro.filtrosBusqueda(t)],
  });
  // Palabra por palabra: "Volvo D13" encuentra el producto que tiene "Volvo" y "D13", aunque estén
  // en campos distintos o en otro orden. Un solo término se busca igual que antes.
  const terminos = terminosBusqueda(q);
  return terminos.length <= 1 ? condicion(terminos[0] ?? q.trim()) : { AND: terminos.map(condicion) };
}

// Más palabras no mejoran la búsqueda y alargan la consulta.
const MAXIMO_TERMINOS = 6;

/** Palabras distintas de lo escrito, sin repetir (sin importar mayúsculas). */
export function terminosBusqueda(q: string): string[] {
  const vistos = new Set<string>();
  const terminos: string[] = [];
  for (const t of q.trim().split(/\s+/)) {
    const clave = t.toLowerCase();
    if (!t || vistos.has(clave)) continue;
    vistos.add(clave);
    terminos.push(t);
  }
  return terminos.slice(0, MAXIMO_TERMINOS);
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
 * o del texto del rubro · 5 todas las palabras están en el nombre o el texto del rubro · 6 resto
 * (ej. solo coincide por vehículo o código equivalente).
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
  // Varias palabras: mejor si todas están en el nombre o en el texto del rubro.
  const terminos = terminosBusqueda(texto);
  if (terminos.length > 1 && terminos.every((t) => nombre.includes(t) || otro.includes(t))) return 5;
  return 6;
}

/** Compara dos productos por relevancia y, a igual relevancia, por nombre (sin importar mayúsculas). */
export function compararRelevancia<T extends ProductoConFicha>(q: string, rubro: Rubro) {
  const nivel = (p: T) => relevanciaProducto(p, rubro.textoRelevancia(p), q);
  return (a: T, b: T) => nivel(a) - nivel(b) || a.descripcion.localeCompare(b.descripcion, 'es', { sensitivity: 'base' });
}
