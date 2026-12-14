// Verifica que el backend empaquetado funcione con las dependencias que quedaron tras la limpieza:
// carga el cliente de Prisma generado y hace una consulta en una base SQLite temporal.
// Uso: node verificar-paquete.mjs <carpeta del backend empaquetado>
import { createRequire } from 'node:module';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const carpeta = process.argv[2];
if (!carpeta) throw new Error('Falta la carpeta del backend empaquetado');
if (existsSync(join(carpeta,'node_modules','prisma')) || existsSync(join(carpeta,'node_modules','cross-spawn'))) {
  throw new Error('El paquete de producción contiene herramientas de desarrollo no requeridas');
}
const requerir = createRequire(join(carpeta, 'package.json'));

const { PrismaBetterSqlite3 } = await import(pathToFileURL(requerir.resolve('@prisma/adapter-better-sqlite3')).href);
const { PrismaClient } = await import(pathToFileURL(join(carpeta, 'dist', 'generated', 'prisma', 'client.js')).href);

const archivo = join(tmpdir(), `verificar-farmacia-${process.pid}.db`);
const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${archivo}` }) });
let fila;
try {
  [fila] = await prisma.$queryRawUnsafe('SELECT 1 AS ok');
} finally {
  await prisma.$disconnect();
  for (const extra of ['', '-wal', '-shm', '-journal']) rmSync(archivo + extra, { force: true });
}
if (Number(fila?.ok) !== 1) throw new Error('La consulta de prueba no devolvió el resultado esperado');
console.log('Dependencias del paquete OK (Prisma + SQLite)');
