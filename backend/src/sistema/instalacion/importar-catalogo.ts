// Carga en esta instalación el catálogo exportado con exportar-catalogo (vehículos, marcas,
// ubicaciones y productos con foto y stock). Requiere que la tienda ya exista (crear-tienda).
// No borra nada: los productos cuyo código ya existe se saltan, y se puede volver a correr.
// El stock entra como un lote sin vencimiento (igual que la importación desde Excel).
// Uso (desde la carpeta backend, con DATABASE_URL apuntando a la base de destino):
//   npm run importar-catalogo -- catalogo.json
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../../generated/prisma/client.js';
import { cargarStockInicial } from '../../comercial/inventario/inventario.js';
import { aplicarMigraciones } from './migraciones.js';
import type { Catalogo } from './catalogo.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const origen = resolve(process.argv[2] ?? 'catalogo.json');
if (!existsSync(origen)) {
  console.error(`No existe el archivo: ${origen}`);
  process.exit(1);
}
const catalogo = JSON.parse(readFileSync(origen, 'utf8')) as Catalogo;
if (catalogo.formato !== 1) {
  console.error('Formato de catálogo no reconocido.');
  process.exit(1);
}

const url = process.env.DATABASE_URL ?? 'file:./farmacia.db';
const archivo = resolve(url.replace(/^file:/, ''));
aplicarMigraciones(archivo, join(import.meta.dirname, '..', '..', '..', 'prisma', 'migrations'));
const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${archivo}` }) });

try {
  const tienda = await prisma.tienda.findFirst({ select: { id: true } });
  if (!tienda) throw new Error('Primero crea la tienda (npm run crear-tienda).');
  const tiendaId = tienda.id;

  // Vehículos: se crean los que faltan y se completa su clasificación (marca, modelo, motor, años).
  for (const v of catalogo.versiones) {
    let modeloId: number | null = null;
    if (v.marca && v.modelo) {
      const marca = await prisma.marcaVehiculo.upsert({ where: { nombre: v.marca }, create: { nombre: v.marca }, update: {} });
      const clave = { marcaId: marca.id, nombre: v.modelo };
      modeloId = (await prisma.modeloVehiculo.upsert({ where: { marcaId_nombre: clave }, create: clave, update: {} })).id;
    }
    const campos = { modeloId, motor: v.motor, desde: v.desde, hasta: v.hasta };
    const existe = await prisma.versionVehiculo.findUnique({ where: { etiqueta: v.etiqueta } });
    if (!existe) await prisma.versionVehiculo.create({ data: { etiqueta: v.etiqueta, ...campos } });
    else if (!existe.modeloId && modeloId) await prisma.versionVehiculo.update({ where: { etiqueta: v.etiqueta }, data: campos });
  }
  for (const nombre of catalogo.marcas) await prisma.marca.upsert({ where: { nombre }, create: { nombre }, update: {} });
  for (const nombre of catalogo.ubicaciones) await prisma.ubicacion.upsert({ where: { nombre }, create: { nombre }, update: {} });

  const presentaciones = new Map<string, number>();
  const tipos = new Map<string, number>();
  const presentacion = async (p: { nombre: string; nombreCorto: string }) => {
    if (!presentaciones.has(p.nombre)) {
      const hay = await prisma.presentacion.findFirst({ where: { tiendaId, nombre: p.nombre, eliminadoEn: null }, select: { id: true } });
      presentaciones.set(p.nombre, hay?.id ?? (await prisma.presentacion.create({ data: { tiendaId, ...p } })).id);
    }
    return presentaciones.get(p.nombre)!;
  };
  const tipo = async (nombre: string) => {
    if (!tipos.has(nombre)) {
      const hay = await prisma.tipo.findFirst({ where: { tiendaId, nombre, eliminadoEn: null }, select: { id: true } });
      tipos.set(nombre, hay?.id ?? (await prisma.tipo.create({ data: { tiendaId, nombre } })).id);
    }
    return tipos.get(nombre)!;
  };

  let creados = 0;
  const saltados: string[] = [];
  for (const p of catalogo.productos) {
    if (await prisma.producto.findUnique({ where: { codigo: p.codigo }, select: { id: true } })) {
      saltados.push(p.codigo);
      continue;
    }
    const presentacionId = await presentacion(p.presentacion);
    const tipoId = await tipo(p.tipo);
    await prisma.$transaction(async (tx) => {
      const r = p.repuesto;
      const producto = await tx.producto.create({
        data: {
          tiendaId,
          codigo: p.codigo,
          descripcion: p.descripcion,
          precioCentavos: p.precioCentavos,
          precioCompraCentavos: p.precioCompraCentavos,
          stockMinimo: p.stockMinimo,
          unidadesPorTira: p.unidadesPorTira,
          precioTiraCentavos: p.precioTiraCentavos,
          empaque: p.empaque,
          presentacionId,
          tipoId,
          imagenVersion: p.imagen ? 1 : null,
          imagen: p.imagen
            ? { create: { tipo: p.imagen.tipo, datos: Buffer.from(p.imagen.base64, 'base64'), tamano: Buffer.from(p.imagen.base64, 'base64').length } }
            : undefined,
          repuesto: r
            ? {
                create: {
                  parte: r.parte,
                  oem: r.oem,
                  procedencia: r.procedencia,
                  medidas: r.medidas,
                  articulo: r.articulo,
                  marca: r.marca ? { connect: { nombre: r.marca } } : undefined,
                  ubicacion: r.ubicacion ? { connect: { nombre: r.ubicacion } } : undefined,
                  referencias: { create: [...new Set(r.referencias)].map((codigo) => ({ codigo })) },
                  aplicaciones: { create: [...new Set(r.aplicaciones)].map((etiqueta) => ({ version: { connect: { etiqueta } } })) },
                },
              }
            : undefined,
        },
      });
      await cargarStockInicial(tx, producto.id, p.existencia, p.precioCompraCentavos);
    });
    creados++;
  }

  console.log(`Importado: ${creados} productos nuevos, ${catalogo.versiones.length} vehículos revisados.`);
  if (saltados.length) console.log(`Ya existían (no se tocaron): ${saltados.length} → ${saltados.slice(0, 20).join(', ')}${saltados.length > 20 ? '…' : ''}`);
} catch (error) {
  console.error(`No se importó el catálogo: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
