// Alta de una tienda sin navegador. Lo usará el panel de cuentas para crear la instancia de un cliente
// en la nube (MODO=nube), donde el registro desde localhost no existe.
// Uso (desde la carpeta backend, con DATABASE_URL apuntando a la base del cliente):
//   npm run preparar-base
//   echo '{"rubro":"REPUESTOS","tienda":"…","nombre":"…","usuario":"…","clave":"…","direccion":"…","telefono":"","nit":""}' | npm run crear-tienda
// Los datos llegan por la entrada estándar para que la clave no quede en el historial de comandos.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../../generated/prisma/client.js';
import { registro } from '../tiendas/tienda.schemas.js';
import { registrarTienda } from '../tiendas/tienda.service.js';

if (existsSync('.env')) process.loadEnvFile('.env');

let entrada = '';
for await (const parte of process.stdin) entrada += parte;
const datos = registro.safeParse(JSON.parse(entrada || '{}'));
if (!datos.success) {
  console.error(`Datos de alta no válidos: ${datos.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  process.exit(1);
}

const url = process.env.DATABASE_URL ?? 'file:./farmacia.db';
const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${resolve(url.replace(/^file:/, ''))}` }) });
try {
  await registrarTienda(prisma, datos.data);
  console.log(`Tienda creada: ${datos.data.tienda} (${datos.data.rubro})`);
} catch (error) {
  console.error(`No se creó la tienda: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
