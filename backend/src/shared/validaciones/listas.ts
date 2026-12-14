import { z } from 'zod';

// Filtros de varios valores: ?tipoIds=1,4,7  o  ?tipoIds=1&tipoIds=4 (los dos sirven).
const aLista = (v: unknown) => {
  const lista = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : v;
  return Array.isArray(lista) ? lista.map((x) => (typeof x === 'string' ? x.trim() : x)).filter((x) => x !== '') : lista;
};

/** Lista de ids (vacía = sin filtro). */
export const listaIdsSchema = (mensaje: string) =>
  z.preprocess(aLista, z.array(z.coerce.number({ error: mensaje }).int(mensaje).min(1, mensaje)).max(200, 'Demasiados valores')).optional().default([]);

/** Lista de valores fijos (vacía = sin filtro). */
export const listaDeSchema = <const T extends readonly [string, ...string[]]>(valores: T, mensaje: string) =>
  z.preprocess(aLista, z.array(z.enum(valores, { error: mensaje })).max(valores.length)).optional().default([]);

/** Lista de textos cortos (ej: claves de permisos). */
export const listaTextosSchema = () => z.preprocess(aLista, z.array(z.string().max(40)).max(50)).optional().default([]);
