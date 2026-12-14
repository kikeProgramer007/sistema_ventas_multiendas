import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';

/**
 * Aplica las migraciones pendientes de prisma/migrations sin necesitar el CLI de Prisma
 * (la PC del cliente solo tiene la app compilada).
 *
 * Registra cada migración en la tabla "_prisma_migrations" con el mismo formato que Prisma,
 * así `npx prisma migrate deploy` / `migrate status` siguen reconociendo la base.
 */
export function aplicarMigraciones(archivoDb: string, carpetaMigraciones: string, log: (m: string) => void = console.log) {
  if (!existsSync(carpetaMigraciones)) throw new Error(`No existe la carpeta de migraciones: ${carpetaMigraciones}`);
  const db = new Database(archivoDb);
  try {
    db.pragma('journal_mode = WAL');
    db.exec(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" TEXT PRIMARY KEY NOT NULL,
      "checksum" TEXT NOT NULL,
      "finished_at" DATETIME,
      "migration_name" TEXT NOT NULL,
      "logs" TEXT,
      "rolled_back_at" DATETIME,
      "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
      "applied_steps_count" INTEGER UNSIGNED NOT NULL DEFAULT 0
    )`);

    const aplicadas = new Set(
      db
        .prepare('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL')
        .all()
        .map((f) => (f as { migration_name: string }).migration_name),
    );
    const pendientes = readdirSync(carpetaMigraciones)
      .filter((n) => /^\d+_/.test(n) && existsSync(join(carpetaMigraciones, n, 'migration.sql')))
      .sort()
      .filter((n) => !aplicadas.has(n));

    for (const nombre of pendientes) {
      const sql = readFileSync(join(carpetaMigraciones, nombre, 'migration.sql'), 'utf8');
      const id = randomUUID();
      const checksum = createHash('sha256').update(sql).digest('hex');
      // En migraciones con reconstrucción, deshabilitar las FK antes de BEGIN.
      // Envolver también el registro de la migración para poder reintentar tras una interrupción.
      const reconstruir = nombre === '20261214150000_normalizacion';
      const sentencias = reconstruir
        ? sql.slice(sql.indexOf('BEGIN IMMEDIATE;') + 'BEGIN IMMEDIATE;'.length, sql.lastIndexOf('COMMIT;'))
        : sql;
      const aplicar = () => {
        db.prepare('INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at) VALUES (?, ?, ?, ?)').run(
          id,
          checksum,
          nombre,
          Date.now(),
        );
        db.exec(sentencias);
        db.prepare('UPDATE "_prisma_migrations" SET finished_at = ?, applied_steps_count = 1 WHERE id = ?').run(
          Date.now(),
          id,
        );
      };
      // Las migraciones anteriores administran sus propias transacciones y PRAGMA.
      if (reconstruir) {
        db.pragma('foreign_keys = OFF');
        try {
          db.transaction(aplicar).immediate();
        } finally {
          db.pragma('foreign_keys = ON');
        }
      } else if (nombre === '20261214120000_multirrubro'||nombre==='20261214170000_opciones_cotizacion') db.transaction(aplicar).immediate();
      else aplicar();
      log(`Migración aplicada: ${nombre}`);
    }
    if (pendientes.length === 0) log('La base ya está al día.');
    return pendientes;
  } finally {
    db.close();
  }
}
