import { httpArchivo } from '@/shared/api/http';
import { dos } from './fechaLocal';

export type FormatoExportacion = 'pdf' | 'excel';

/** Arma "?a=1&b=x" sin los valores vacíos (null, undefined, ''). */
type Valor = string | number | null | undefined | (string | number)[];

export function consulta(parametros: Record<string, Valor>) {
  const p = new URLSearchParams();
  for (const [clave, valor] of Object.entries(parametros)) {
    const texto = Array.isArray(valor) ? valor.join(',') : valor;
    if (texto !== null && texto !== undefined && texto !== '') p.set(clave, String(texto));
  }
  const cadena = p.toString();
  return cadena ? `?${cadena}` : '';
}

/** Descarga el documento de un endpoint /exportar con los filtros que se ven en pantalla. */
export function exportar(ruta: string, formato: FormatoExportacion, parametros: Record<string, Valor>) {
  return httpArchivo(`${ruta}${consulta({ ...parametros, formato })}`);
}

/** Nombre de archivo con fecha y hora: "ventas_2026-11-29_2210". */
export function nombreConFecha(base: string) {
  const f = new Date();
  return `${base}_${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}_${dos(f.getHours())}${dos(f.getMinutes())}`;
}

/** Guarda un archivo en Descargas. */
export function descargarArchivo(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
