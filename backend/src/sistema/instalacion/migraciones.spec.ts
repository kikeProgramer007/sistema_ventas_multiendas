import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { aplicarMigraciones, modoMigracion } from './migraciones.js';

const carpeta = join(import.meta.dirname, '../../../prisma/migrations');
const sql = (nombre: string) => readFileSync(join(carpeta, nombre, 'migration.sql'), 'utf8');
const todas = () => readdirSync(carpeta).filter((n) => /^\d+_/.test(n)).sort();

describe('ejecutor de migraciones', () => {
  it('decide el modo por el contenido de la migración', () => {
    expect(modoMigracion(sql('20261214150000_normalizacion'))).toBe('reconstruccion');
    expect(modoMigracion(sql('20261214120000_multirrubro'))).toBe('transaccion');
    expect(modoMigracion(sql('20261214170000_opciones_cotizacion'))).toBe('transaccion');
    expect(modoMigracion(sql('20261129014442_anular_venta'))).toBe('propia');
    expect(modoMigracion(sql('20261213110000_quitar_comprobante_movimientos'))).toBe('propia');
    expect(modoMigracion('CREATE TABLE x (id INTEGER);')).toBe('transaccion');
  });

  it('aplica toda la cadena a una base nueva y no repite nada', () => {
    const dir = mkdtempSync(join(tmpdir(), 'migraciones-'));
    try {
      const archivo = join(dir, 'base.db');
      const log = () => undefined;
      aplicarMigraciones(archivo, carpeta, log);
      const db = new Database(archivo);
      const aplicadas = db.prepare('SELECT count(*) AS n FROM _prisma_migrations WHERE finished_at IS NOT NULL').get() as { n: number };
      expect(aplicadas.n).toBe(todas().length);
      expect(db.pragma('foreign_key_check')).toEqual([]);
      db.close();
      // Segunda pasada: no hay nada pendiente.
      expect(aplicarMigraciones(archivo, carpeta, log)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('una migración que falla no deja cambios a medias y queda pendiente', () => {
    const dir = mkdtempSync(join(tmpdir(), 'migraciones-'));
    try {
      const propias = join(dir, 'migrations');
      const crear = (nombre: string, contenido: string) => {
        mkdirSync(join(propias, nombre), { recursive: true });
        writeFileSync(join(propias, nombre, 'migration.sql'), contenido);
      };
      crear('1_base', 'CREATE TABLE a (id INTEGER PRIMARY KEY);');
      crear('2_falla', 'CREATE TABLE b (id INTEGER PRIMARY KEY);\nINSERT INTO no_existe VALUES (1);');
      const archivo = join(dir, 'base.db');
      expect(() => aplicarMigraciones(archivo, propias, () => undefined)).toThrow();
      const db = new Database(archivo);
      const tablas = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('a','b')").all();
      expect(tablas).toEqual([{ name: 'a' }]);
      const registradas = db.prepare('SELECT migration_name FROM _prisma_migrations').all();
      expect(registradas).toEqual([{ migration_name: '1_base' }]);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
