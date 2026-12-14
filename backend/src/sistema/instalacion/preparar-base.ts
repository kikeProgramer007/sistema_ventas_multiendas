// Prepara la base de datos en la PC del cliente: crea/actualiza las tablas y carga los datos iniciales.
// Uso (desde la carpeta backend):  npm run preparar-base
// Se puede correr en cada actualización: solo aplica lo que falta y no duplica datos.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../../generated/prisma/client.js';
import { aplicarMigraciones } from './migraciones.js';
import { sembrarDatosIniciales } from './datos-iniciales.js';

// Lee backend/.env con el lector de Node (sin dependencias de desarrollo).
if (existsSync('.env')) process.loadEnvFile('.env');

const url = process.env.DATABASE_URL ?? 'file:./farmacia.db';
const archivo = resolve(url.replace(/^file:/, ''));
const migraciones = join(import.meta.dirname, '..', '..', '..', 'prisma', 'migrations');

console.log(`Base de datos: ${archivo}`);
aplicarMigraciones(archivo, migraciones);

const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${archivo}` }) });
try {
  await sembrarDatosIniciales(prisma);
} finally {
  await prisma.$disconnect();
}
