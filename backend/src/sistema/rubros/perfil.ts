import { TIENDA_ACTUAL } from '../../shared/constantes/tienda.js';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { OPCIONES, RUBROS, obtenerRubro, type CodigoRubro, type Manifiesto, type Opcion, type Rubro } from '../../rubros/index.js';

/** Valores iniciales de cada rubro (los manifiestos). */
export const perfiles = Object.fromEntries(Object.entries(RUBROS).map(([codigo, r]) => [codigo, r.manifiesto])) as Record<
  CodigoRubro,
  Manifiesto
>;
export type Modulo = Opcion;

/**
 * Perfil de la tienda: rubro + opciones vigentes. Cada opción toma el valor guardado en opcion_tienda
 * o, si no hay, el del manifiesto. Una opción que el rubro no admite queda siempre apagada.
 */
export async function perfil(db: Prisma.TransactionClient) {
  const tienda = await db.tienda.findUnique({ where: { id: TIENDA_ACTUAL }, include: { opciones: true } });
  if (!tienda) return null;
  const rubro = obtenerRubro(tienda.rubro);
  const opciones: Manifiesto = { ...rubro.manifiesto };
  for (const o of tienda.opciones) if ((OPCIONES as readonly string[]).includes(o.codigo)) opciones[o.codigo as Opcion] = o.habilitada;
  for (const codigo of OPCIONES) if (!rubro.admite.includes(codigo)) opciones[codigo] = false;
  return { rubro: rubro.codigo as CodigoRubro, ...opciones, diasCotizacion: tienda.diasCotizacion };
}

/** Rubro activo y opciones de la tienda. Lanza un error si la instalación todavía no se registró. */
export async function rubroActivo(db: Prisma.TransactionClient): Promise<{ rubro: Rubro; opciones: Manifiesto }> {
  const p = await perfil(db);
  if (!p) throw new BadRequestException('Tienda no registrada');
  const { rubro, diasCotizacion: _dias, ...opciones } = p;
  return { rubro: obtenerRubro(rubro), opciones };
}

export async function exigirModulo(db: Prisma.TransactionClient, modulo: Modulo) {
  if (!(await perfil(db))?.[modulo]) throw new ForbiddenException('Módulo deshabilitado en esta tienda');
}

export async function exigirRubro(db: Prisma.TransactionClient, codigo: CodigoRubro) {
  if ((await perfil(db))?.rubro !== codigo) throw new ForbiddenException('Función no disponible en este rubro');
}
