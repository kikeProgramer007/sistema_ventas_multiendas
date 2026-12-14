import { TIENDA_ACTUAL } from '../../shared/constantes/tienda.js';
import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';

import { farmaciaManifest } from '../../rubros/farmacia/farmacia.manifest.js';
import { repuestosManifest } from '../../rubros/repuestos/repuestos.manifest.js';
export const perfiles: Record<'FARMACIA' | 'REPUESTOS', Record<keyof typeof farmaciaManifest, boolean>> = {
  FARMACIA: farmaciaManifest,
  REPUESTOS: repuestosManifest,
};
export type Modulo = keyof typeof perfiles.FARMACIA;
export async function perfil(db: Prisma.TransactionClient) {
  const tienda = await db.tienda.findUnique({ where: { id: TIENDA_ACTUAL }, include: { opciones: true } });
  if (!tienda) return null;
  const rubro = tienda.rubro as keyof typeof perfiles;
  const opciones = { ...perfiles[rubro] };
  for (const o of tienda.opciones) if (Object.hasOwn(opciones, o.codigo)) opciones[o.codigo as Modulo] = o.habilitada;
  if (rubro !== 'REPUESTOS') opciones.vehiculos = false;
  return { rubro, ...opciones, diasCotizacion: tienda.diasCotizacion };
}
export async function exigirModulo(db: Prisma.TransactionClient, modulo: Modulo) {
  if (!(await perfil(db))?.[modulo]) throw new ForbiddenException('Módulo deshabilitado en esta tienda');
}
