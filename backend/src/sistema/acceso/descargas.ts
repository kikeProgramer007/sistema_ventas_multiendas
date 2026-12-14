import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Nombre del instalador de colaboradores que se ofrece para descargar desde el servidor. */
export const INSTALADOR_COLABORADOR = 'FarmaciaConnect.exe';

/**
 * Carpeta "descargas" junto a backend/ y frontend/ (en la PC del cliente: ...\app\descargas).
 * Se puede cambiar con DESCARGAS_DIR.
 */
export function carpetaDescargas(): string {
  return resolve(process.env.DESCARGAS_DIR ?? join(import.meta.dirname, '..', '..', '..', '..', 'descargas'));
}

export function hayInstaladorColaborador(): boolean {
  return existsSync(join(carpetaDescargas(), INSTALADOR_COLABORADOR));
}
