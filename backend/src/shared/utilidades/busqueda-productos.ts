import {filtroRepuesto} from '../../rubros/repuestos/productos/busqueda.js';
import type { Prisma } from '../../generated/prisma/client.js';

/**
 * Búsqueda de productos por texto (venta y compra): código de barras, nombre comercial o
 * nombre genérico. Ej.: "ibuprofeno" encuentra "Ibuprofeno 400 mg" y también "Mebidox 600 mg"
 * si su nombre genérico es Ibuprofeno.
 */
export function filtroBusquedaProducto(q: string): Prisma.ProductoWhereInput {
  return {
    activo: true,
    OR: [filtroRepuesto(q),{ codigo: q }, { codigo: { startsWith: q } }, { descripcion: { contains: q } }, {farmacia:{nombreGenerico:{contains:q}}}],
  };
}

// Cuántos candidatos se traen de la base antes de ordenar por relevancia y recortar.
export const CANDIDATOS_BUSQUEDA = 200;

const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/**
 * Qué tan bien coincide un producto con lo escrito (menor = mejor):
 * 0 código exacto · 1 el nombre empieza con el texto · 2 alguna palabra del nombre empieza con el texto
 * 3 el genérico empieza con el texto · 4 el texto está dentro del nombre o del genérico · 5 resto.
 */
export function relevanciaProducto(p: { codigo: string; descripcion: string; nombreGenerico?:string; farmacia?:{nombreGenerico:string}|null }, q: string): number {
  const texto = normalizar(q);
  const nombre = normalizar(p.descripcion);
  const generico = normalizar(p.farmacia?.nombreGenerico??p.nombreGenerico??"");
  if (p.codigo === q.trim()) return 0;
  if (nombre.startsWith(texto)) return 1;
  if (nombre.split(/[\s\-/(),.]+/).some((palabra) => palabra.startsWith(texto))) return 2;
  if (generico.startsWith(texto) || generico.split(/[\s\-/(),.]+/).some((palabra) => palabra.startsWith(texto))) return 3;
  if (nombre.includes(texto) || generico.includes(texto)) return 4;
  return 5;
}

/** Compara dos productos por relevancia y, a igual relevancia, por nombre (sin importar mayúsculas). */
export function compararRelevancia<T extends { codigo: string; descripcion: string; nombreGenerico?:string; farmacia?:{nombreGenerico:string}|null }>(q: string) {
  return (a: T, b: T) => relevanciaProducto(a, q) - relevanciaProducto(b, q) || a.descripcion.localeCompare(b.descripcion, 'es', { sensitivity: 'base' });
}

