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
      const modo = modoMigracion(sql);
      const sentencias = modo === 'reconstruccion' ? cuerpoTransaccion(sql) : sql;
      // El registro en _prisma_migrations va dentro de la misma transacción: si se corta a la mitad,
      // la migración queda pendiente y se puede reintentar.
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
      if (modo === 'reconstruccion') {
        // Reconstruye tablas: las FK se apagan fuera de la transacción (SQLite no permite hacerlo dentro).
        db.pragma('foreign_keys = OFF');
        try {
          db.transaction(aplicar).immediate();
        } finally {
          db.pragma('foreign_keys = ON');
        }
      } else if (modo === 'transaccion') db.transaction(aplicar).immediate();
      else aplicar();
      log(`Migración aplicada: ${nombre}`);
    }
    if (pendientes.length === 0) log('La base ya está al día.');
    return pendientes;
  } finally {
    db.close();
  }
}

/**
 * Cómo se aplica una migración, según su propio contenido (no según su nombre):
 * - `reconstruccion`: trae `PRAGMA foreign_keys=OFF` y su propio `BEGIN IMMEDIATE … COMMIT`.
 *   Se ejecuta el cuerpo dentro de una transacción con las FK apagadas.
 * - `propia`: maneja sus propias transacciones o PRAGMA (migraciones antiguas generadas por Prisma).
 *   Se ejecuta tal cual.
 * - `transaccion`: todo lo demás. Se envuelve en una transacción: si falla, no queda a medias.
 *   Es el caso de toda migración nueva que no necesite reconstruir tablas.
 */
export function modoMigracion(sql: string): 'reconstruccion' | 'propia' | 'transaccion' {
  const fkApagadas = /PRAGMA\s+foreign_keys\s*=\s*OFF/i.test(sql);
  if (fkApagadas && /BEGIN\s+IMMEDIATE\s*;/i.test(sql) && /COMMIT\s*;/i.test(sql)) return 'reconstruccion';
  if (/\bPRAGMA\b/i.test(sql) || /^\s*(BEGIN|COMMIT)\b/im.test(sql)) return 'propia';
  return 'transaccion';
}

/** Sentencias entre `BEGIN IMMEDIATE;` y el último `COMMIT;`. */
function cuerpoTransaccion(sql: string) {
  const inicio = sql.search(/BEGIN\s+IMMEDIATE\s*;/i);
  const marca = sql.slice(inicio).match(/BEGIN\s+IMMEDIATE\s*;/i)![0];
  return sql.slice(inicio + marca.length, sql.lastIndexOf('COMMIT;'));
}
