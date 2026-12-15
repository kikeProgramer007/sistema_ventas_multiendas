import type { Prisma } from '../../generated/prisma/client.js';
import { enDias, fechaADate, hoyLocal } from '../../shared/utilidades/fechas.js';

/**
 * Reglas de inventario por lotes, compartidas por productos, ventas, compras y reportes.
 *
 * - El stock real vive en los lotes. `producto.existencia` es la suma de sus lotes
 *   activos y se actualiza en la MISMA transacción que cambia un lote.
 * - Un lote vencido no se vende. Uno "por vencer" sí, y se ofrece primero.
 */

export type EstadoLote = 'vencido' | 'por_vencer' | 'ok';
export type AlertaProducto = 'agotados' | 'stock_bajo' | 'por_vencer' | 'vencidos';

/** Fechas de referencia para clasificar lotes: hoy y el límite del aviso. */
export function referenciaVencimiento(diasPorVencer: number) {
  return { hoy: fechaADate(hoyLocal()), limite: enDias(diasPorVencer) };
}

export function estadoLote(vencimiento: Date | null, ref: { hoy: Date; limite: Date }): EstadoLote {
  if (!vencimiento) return 'ok';
  if (vencimiento < ref.hoy) return 'vencido';
  if (vencimiento <= ref.limite) return 'por_vencer';
  return 'ok';
}

/** Lotes que cuentan como stock: activos y con unidades. */
export const loteConStock = { activo: true, existencia: { gt: 0 } } satisfies Prisma.LoteWhereInput;

/** Orden de venta: primero el que vence antes; los que no vencen, al final. */
export const ordenLotes = [{ vencimiento: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }] satisfies Prisma.LoteOrderByWithRelationInput[];

/**
 * Filtro de productos por alerta.
 * `stockMinimo` es una referencia a la columna (cada producto tiene su propio mínimo).
 */
export function filtroAlerta(
  alerta: AlertaProducto,
  ref: { hoy: Date; limite: Date },
  stockMinimo: Prisma.IntFieldRefInput<'Producto'>,
): Prisma.ProductoWhereInput {
  switch (alerta) {
    case 'agotados':
      return { existencia: { lte: 0 } };
    case 'stock_bajo':
      return { existencia: { gt: 0, lte: stockMinimo } };
    case 'por_vencer':
      return { lotes: { some: { ...loteConStock, vencimiento: { gte: ref.hoy, lte: ref.limite } } } };
    case 'vencidos':
      return { lotes: { some: { ...loteConStock, vencimiento: { lt: ref.hoy } } } };
  }
}

/** Recalcula `producto.existencia` sumando sus lotes activos. Llamar dentro de la transacción. */
export async function sincronizarExistencia(tx: Prisma.TransactionClient, productoIds: Iterable<number>) {
  for (const productoId of new Set(productoIds)) {
    const suma = await tx.lote.aggregate({ where: { productoId, activo: true }, _sum: { existencia: true } });
    const proximo = await tx.lote.aggregate({ where: { productoId, ...loteConStock, vencimiento: { not: null } }, _min: { vencimiento: true } });
    await tx.producto.update({
      where: { id: productoId },
      data: { existencia: suma._sum.existencia ?? 0, proximoVencimiento: proximo._min.vencimiento },
    });
  }
}

/**
 * Stock inicial de un producto que todavía no tiene lotes (importación desde Excel): un lote sin
 * vencimiento con esas unidades y su costo. Llamar dentro de la transacción.
 */
export async function cargarStockInicial(tx: Prisma.TransactionClient, productoId: number, unidades: number, costoCentavos: number) {
  if (unidades > 0) {
    if (await tx.lote.count({ where: { productoId } })) throw new Error('El producto ya tiene lotes: el stock inicial solo se carga una vez.');
    await tx.lote.create({
      data: { productoId, numero: '', vencimiento: null, cantidadInicial: unidades, existencia: unidades, costoCentavos },
    });
  }
  await sincronizarExistencia(tx, [productoId]);
}

/**
 * Deja los lotes del producto de acuerdo con su `existencia` (llamar dentro de la transacción, antes de mover stock):
 * - Si hay más existencia que en lotes (stock cargado sin lote), crea un lote sin vencimiento con la diferencia.
 * - Si hay menos (bajas hechas con el ajuste anterior, que no tocaba los lotes), descuenta la diferencia de los
 *   lotes; si no, al recalcular la existencia esas unidades "reaparecerían".
 */
export async function asegurarCoberturaLotes(tx: Prisma.TransactionClient, productoId: number) {
  const producto = await tx.producto.findUniqueOrThrow({
    where: { id: productoId },
    select: { existencia: true, precioCompraCentavos: true },
  });
  const suma = await tx.lote.aggregate({ where: { productoId, activo: true }, _sum: { existencia: true } });
  const diferencia = Math.max(0, producto.existencia) - (suma._sum.existencia ?? 0);
  if (diferencia > 0) {
    await tx.lote.create({
      data: {
        productoId,
        numero: '',
        vencimiento: null,
        cantidadInicial: diferencia,
        existencia: diferencia,
        costoCentavos: producto.precioCompraCentavos,
      },
    });
  } else if (diferencia < 0) {
    await descontarDeLotes(tx, productoId, -diferencia);
  }
}

/**
 * Ajuste de inventario (corrección por conteo físico) sobre los lotes, para que la existencia y los lotes
 * nunca se separen. Negativo: descuenta primero de los lotes vencidos y luego del que vence antes.
 * Positivo: suma al lote más reciente del producto (o a uno nuevo sin vencimiento si no tiene).
 * Devuelve la existencia final. Lanza un error si se quiere restar más de lo que hay.
 */
export async function ajustarLotes(tx: Prisma.TransactionClient, productoId: number, cantidad: number): Promise<number> {
  await asegurarCoberturaLotes(tx, productoId);
  if (cantidad < 0) {
    const suma = await tx.lote.aggregate({ where: { productoId, activo: true }, _sum: { existencia: true } });
    const hay = suma._sum.existencia ?? 0;
    if (-cantidad > hay) throw Object.assign(new Error(`No puedes restar ${-cantidad}: el producto tiene ${hay}.`), { codigo: 'STOCK' });
    await descontarDeLotes(tx, productoId, -cantidad);
  } else if (cantidad > 0) {
    const lote = await tx.lote.findFirst({ where: { productoId, activo: true }, orderBy: { id: 'desc' }, select: { id: true } });
    if (lote) {
      await tx.lote.update({ where: { id: lote.id }, data: { existencia: { increment: cantidad } } });
    } else {
      const producto = await tx.producto.findUniqueOrThrow({ where: { id: productoId }, select: { precioCompraCentavos: true } });
      await tx.lote.create({ data: { productoId, numero: '', vencimiento: null, cantidadInicial: cantidad, existencia: cantidad, costoCentavos: producto.precioCompraCentavos } });
    }
  }
  await sincronizarExistencia(tx, [productoId]);
  const producto = await tx.producto.findUniqueOrThrow({ where: { id: productoId }, select: { existencia: true } });
  return producto.existencia;
}

/** Baja de unidades de los lotes (incluye vencidos): primero los vencidos y los que vencen antes; sin fecha al final. */
async function descontarDeLotes(tx: Prisma.TransactionClient, productoId: number, unidades: number) {
  const lotes = await tx.lote.findMany({
    where: { productoId, activo: true, existencia: { gt: 0 } },
    orderBy: ordenLotes,
    select: { id: true, existencia: true },
  });
  let restante = unidades;
  for (const lote of lotes) {
    if (restante <= 0) break;
    const tomado = Math.min(lote.existencia, restante);
    await tx.lote.update({ where: { id: lote.id }, data: { existencia: { decrement: tomado } } });
    restante -= tomado;
  }
}

export type ParteFefo = { loteId: number; unidades: number; costoCentavos: number };

/**
 * Descuenta unidades FEFO (vence primero; sin fecha al final). No vende lotes vencidos.
 * Devuelve las partes tomadas de cada lote para registrarlas en el detalle de venta.
 */
export async function descontarFefo(
  tx: Prisma.TransactionClient,
  productoId: number,
  unidades: number,
  descripcion: string,
): Promise<ParteFefo[]> {
  if (unidades <= 0) return [];
  await asegurarCoberturaLotes(tx, productoId);
  const hoy = fechaADate(hoyLocal());
  const lotes = await tx.lote.findMany({
    where: { productoId, activo: true, existencia: { gt: 0 }, OR: [{ vencimiento: null }, { vencimiento: { gte: hoy } }] },
    orderBy: ordenLotes,
    select: { id: true, existencia: true, costoCentavos: true },
  });
  let restante = unidades;
  const partes: ParteFefo[] = [];
  for (const lote of lotes) {
    if (restante <= 0) break;
    const tomado = Math.min(lote.existencia, restante);
    const { count } = await tx.lote.updateMany({
      where: { id: lote.id, activo: true, existencia: { gte: tomado } },
      data: { existencia: { decrement: tomado } },
    });
    if (count === 0) continue;
    partes.push({ loteId: lote.id, unidades: tomado, costoCentavos: lote.costoCentavos });
    restante -= tomado;
  }
  if (restante > 0) {
    const actual = await tx.producto.findUnique({ where: { id: productoId }, select: { existencia: true } });
    throw Object.assign(new Error(`Stock insuficiente de "${descripcion}": quedan ${actual?.existencia ?? 0} unidades.`), {
      codigo: 'STOCK',
    });
  }
  await sincronizarExistencia(tx, [productoId]);
  return partes;
}

/** "aaaa-mm-dd" o null. */
export function fechaCorta(fecha: Date | null): string | null {
  return fecha ? fecha.toISOString().slice(0, 10) : null;
}
