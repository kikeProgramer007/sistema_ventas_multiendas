import type { Prisma } from '../../../generated/prisma/client.js';
import type { AmpliacionMostrador } from '../../contrato.js';

const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
const clave = (t: string) => normalizar(t).replace(/[\s\-./]/g, '');

const incluir = {
  marca: { select: { nombre: true } },
  ubicacion: { select: { nombre: true } },
  referencias: { select: { codigo: true } },
  aplicaciones: { select: { vehiculo: true }, orderBy: { vehiculo: 'asc' } },
} satisfies Prisma.ProductoRepuestoInclude;
type Ficha = Prisma.ProductoRepuestoGetPayload<{ include: typeof incluir }>;

/** Códigos que identifican la pieza: OEM, número de parte y equivalentes, sin espacios ni guiones. */
const codigos = (f: Ficha) => new Set([f.oem, f.parte, ...f.referencias.map((r) => r.codigo)].filter(Boolean).map(clave));

/**
 * Datos del repuesto para el buscador de venta y cotización, y sus equivalentes.
 * Dos piezas son equivalentes si comparten OEM, o si el número de parte o un código equivalente de
 * una figura entre los códigos de la otra (en cualquier dirección). Solo productos activos.
 */
export async function ampliarBusquedaRepuestos(
  db: Prisma.TransactionClient,
  encontrados: number[],
  q: string,
): Promise<AmpliacionMostrador> {
  const fichas = await db.productoRepuesto.findMany({ where: { productoId: { in: encontrados } }, include: incluir });
  const textos = [...new Set(fichas.flatMap((f) => [f.oem, f.parte, ...f.referencias.map((r) => r.codigo)]).filter(Boolean))];
  const candidatas = textos.length
    ? await db.productoRepuesto.findMany({
        where: {
          productoId: { notIn: encontrados },
          producto: { activo: true },
          OR: [{ oem: { in: textos } }, { parte: { in: textos } }, { referencias: { some: { codigo: { in: textos } } } }],
        },
        include: incluir,
        take: 50,
      })
    : [];
  const todas = [...fichas, ...candidatas];

  const terminos = normalizar(q).split(/\s+/).filter((t) => t.length >= 2);
  const datos = new Map<number, Record<string, unknown>>();
  for (const f of todas) {
    datos.set(f.productoId, {
      repuesto: {
        parte: f.parte,
        oem: f.oem,
        referencias: f.referencias.map((r) => r.codigo),
        medidas: f.medidas,
        articulo: f.articulo,
        marca: f.marca?.nombre ?? '',
        ubicacion: f.ubicacion?.nombre ?? '',
        compatibles: f.aplicaciones.map((a) => ({
          vehiculo: a.vehiculo,
          coincide: terminos.some((t) => normalizar(a.vehiculo).includes(t)),
        })),
      },
    });
  }
  const equivalentes = fichas.map((f) => {
    const propios = codigos(f);
    const ids = candidatas
      .filter((c) => {
        // Se compara sin espacios ni guiones: "W 11102" y "W11102" son el mismo código.
        return [...codigos(c)].some((x) => propios.has(x));
      })
      .map((c) => c.productoId);
    return { origen: f.productoId, ids };
  });
  return { datos, equivalentes };
}
