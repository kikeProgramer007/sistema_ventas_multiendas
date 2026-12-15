import type { Rubro } from './contrato.js';
import { farmacia } from './farmacia/farmacia.rubro.js';
import { repuestos } from './repuestos/repuestos.rubro.js';

/**
 * Registro de rubros: el único archivo que conoce la lista completa.
 * Para agregar un rubro: crear su carpeta con un objeto que cumpla `Rubro`, agregarlo aquí
 * y a la tabla `rubro` con una migración.
 */
export const RUBROS = { FARMACIA: farmacia, REPUESTOS: repuestos } as const satisfies Record<string, Rubro>;
export type CodigoRubro = keyof typeof RUBROS;
export const CODIGOS_RUBRO = Object.keys(RUBROS) as [CodigoRubro, ...CodigoRubro[]];

export function esCodigoRubro(codigo: string): codigo is CodigoRubro {
  return Object.hasOwn(RUBROS, codigo);
}

export function obtenerRubro(codigo: string): Rubro {
  if (!esCodigoRubro(codigo)) throw new Error(`Rubro desconocido: ${codigo}`);
  return RUBROS[codigo];
}

export type { Rubro, Opcion, Manifiesto, ProductoConFicha, FichaImportada, ImportacionRubro, AmpliacionMostrador, FiltroCatalogo, CatalogoRubro, ColumnaExtra } from './contrato.js';
export { OPCIONES, incluirFicha } from './contrato.js';
