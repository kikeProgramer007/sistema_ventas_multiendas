import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

let cache: string | null = null;

/**
 * Versión instalada del sistema. En la PC del cliente la deja el instalador en version.txt
 * (junto a la carpeta app\). En desarrollo: FARMACIA_VERSION o "desarrollo".
 */
export function versionSistema(): string {
  if (cache) return cache;
  const archivo = join(import.meta.dirname, '..', '..', '..', '..', '..', 'version.txt'); // dist/common -> {app}\version.txt
  cache =
    process.env.FARMACIA_VERSION?.trim() ||
    (existsSync(archivo) ? readFileSync(archivo, 'utf8').replace(/^﻿/, '').trim() : '') ||
    'desarrollo';
  return cache;
}

/** Compara versiones x.y.z: >0 si a es más nueva que b. "desarrollo" u otro texto cuenta como 0.0.0. */
export function compararVersiones(a: string, b: string): number {
  const partes = (v: string) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : [0, 0, 0]);
  const [pa, pb] = [partes(a), partes(b)];
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}
