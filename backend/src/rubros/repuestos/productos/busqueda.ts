import type { Prisma } from '../../../generated/prisma/client.js';
export function filtroRepuesto(q: string): Prisma.ProductoWhereInput {
  const contains = { contains: q };
  return {
    repuesto: {
      is: {
        OR: [
          { marca: { nombre: contains } },
          { parte: contains },
          { oem: contains },
          { ubicacion: { nombre: contains } },
          { referencias: { some: { codigo: contains } } },
          { aplicaciones: { some: { OR:[{vehiculo:contains},{version:{OR:[{motor:contains},{modelo:{nombre:contains}},{modelo:{marca:{nombre:contains}}}]}}]} } },
        ],
      },
    },
  };
}
