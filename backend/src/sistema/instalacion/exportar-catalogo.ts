// Exporta el catálogo de una base (vehículos, marcas, ubicaciones y productos con su repuesto,
// referencias, vehículos compatibles, foto y stock) a un archivo JSON, para cargarlo en otra
// instalación con importar-catalogo. No exporta ventas, compras, clientes ni usuarios.
// Uso (desde la carpeta backend, con DATABASE_URL apuntando a la base de origen):
//   npm run exportar-catalogo -- catalogo.json          (compilado)
//   npx tsx src/sistema/instalacion/exportar-catalogo.ts catalogo.json   (desarrollo)
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../../generated/prisma/client.js';
import type { Catalogo } from './catalogo.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const destino = resolve(process.argv[2] ?? 'catalogo.json');
const url = process.env.DATABASE_URL ?? 'file:./farmacia.db';
const archivo = resolve(url.replace(/^file:/, ''));
if (!existsSync(archivo)) {
  console.error(`No existe la base: ${archivo}`);
  process.exit(1);
}
const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${archivo}` }) });

try {
  const versiones = await prisma.versionVehiculo.findMany({
    include: { modelo: { include: { marca: true } } },
    orderBy: { etiqueta: 'asc' },
  });
  const productos = await prisma.producto.findMany({
    where: { activo: true, eliminadoEn: null },
    include: {
      presentacion: true,
      tipo: true,
      imagen: true,
      repuesto: { include: { marca: true, ubicacion: true, referencias: true, aplicaciones: true } },
    },
    orderBy: { id: 'asc' },
  });

  const catalogo: Catalogo = {
    formato: 1,
    exportado: new Date().toISOString(),
    versiones: versiones.map((v) => ({
      etiqueta: v.etiqueta,
      marca: v.modelo?.marca.nombre ?? null,
      modelo: v.modelo?.nombre ?? null,
      motor: v.motor,
      desde: v.desde,
      hasta: v.hasta,
    })),
    marcas: (await prisma.marca.findMany({ orderBy: { nombre: 'asc' } })).map((m) => m.nombre),
    ubicaciones: (await prisma.ubicacion.findMany({ orderBy: { nombre: 'asc' } })).map((u) => u.nombre),
    productos: productos.map((p) => ({
      codigo: p.codigo,
      descripcion: p.descripcion,
      precioCentavos: p.precioCentavos,
      precioCompraCentavos: p.precioCompraCentavos,
      existencia: Math.max(0, p.existencia),
      stockMinimo: p.stockMinimo,
      unidadesPorTira: p.unidadesPorTira,
      precioTiraCentavos: p.precioTiraCentavos,
      empaque: p.empaque,
      presentacion: { nombre: p.presentacion.nombre, nombreCorto: p.presentacion.nombreCorto },
      tipo: p.tipo.nombre,
      imagen: p.imagen ? { tipo: p.imagen.tipo, base64: Buffer.from(p.imagen.datos).toString('base64') } : null,
      repuesto: p.repuesto
        ? {
            marca: p.repuesto.marca?.nombre ?? null,
            ubicacion: p.repuesto.ubicacion?.nombre ?? null,
            parte: p.repuesto.parte,
            oem: p.repuesto.oem,
            procedencia: p.repuesto.procedencia,
            medidas: p.repuesto.medidas,
            articulo: p.repuesto.articulo,
            referencias: p.repuesto.referencias.map((r) => r.codigo),
            aplicaciones: p.repuesto.aplicaciones.map((a) => a.vehiculo),
          }
        : null,
    })),
  };

  writeFileSync(destino, JSON.stringify(catalogo));
  const fotos = catalogo.productos.filter((p) => p.imagen).length;
  console.log(`Exportado: ${catalogo.productos.length} productos (${fotos} con foto), ${catalogo.versiones.length} vehículos → ${destino}`);
} catch (error) {
  console.error(`No se exportó el catálogo: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
