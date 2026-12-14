// Datos iniciales para desarrollo: npx prisma db seed
// (la lógica está en src/sistema/instalacion/datos-iniciales.ts, la misma que usa el instalador).
import 'dotenv/config';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { sembrarDatosIniciales } from '../src/sistema/instalacion/datos-iniciales.js';

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? 'file:./farmacia.db' }),
});

sembrarDatosIniciales(prisma)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
