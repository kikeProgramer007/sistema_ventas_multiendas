// Carga el inventario de DEMOSTRACIÓN (para el VPS de prueba o para practicar).
// NO usar en la farmacia del cliente: allí se empieza con la base vacía.
// Uso (desde la carpeta backend):  npm run cargar-demo   (o cargar-demo:dev sin compilar)
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../../generated/prisma/client.js';
import { aplicarMigraciones } from './migraciones.js';
import { sembrarDatosIniciales } from './datos-iniciales.js';
import { sembrarDatosDemo } from './datos-demo.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const url = process.env.DATABASE_URL ?? 'file:./farmacia.db';
const archivo = resolve(url.replace(/^file:/, ''));
const migraciones = join(import.meta.dirname, '..', '..', '..', 'prisma', 'migrations');

console.log(`Base de datos: ${archivo}`);
aplicarMigraciones(archivo, migraciones);

const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${archivo}` }) });
try {
  await sembrarDatosIniciales(prisma, true);
  await sembrarDatosDemo(prisma);
} catch (error) {
  console.error(`No se cargó la demo: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
