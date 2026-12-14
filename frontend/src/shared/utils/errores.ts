import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError, type ErrorDeCampo } from '@/shared/api/http';

// Todo error (del backend, de conexión o de la propia pantalla) se describe igual:
// un título, el mensaje para el usuario y un detalle técnico que se muestra plegado.
export interface InfoError {
  titulo: string;
  mensaje: string;
  /** Filas "Dato: valor" del detalle (código HTTP, referencia, petición, fecha…). */
  datos: [string, string][];
  errores: ErrorDeCampo[];
  /** Texto técnico (detalle del servidor o stack de la pantalla). */
  tecnico?: string;
}

const TITULOS: Record<number, string> = {
  0: 'Sin conexión',
  400: 'Datos no válidos',
  401: 'Sesión no válida',
  403: 'Sin permiso',
  404: 'No encontrado',
  409: 'No se puede completar',
  429: 'Demasiados intentos',
};

export function describirError(error: unknown): InfoError {
  if (error instanceof ApiError) {
    const datos: [string, string][] = [];
    datos.push(['Código', error.status === 0 ? 'Sin respuesta del servidor' : `HTTP ${error.status}`]);
    if (error.codigo) datos.push(['Código interno', error.codigo]);
    if (error.referencia) datos.push(['Referencia', error.referencia]);
    if (error.ruta) datos.push(['Petición', `${error.metodo ?? ''} ${error.ruta}`.trim()]);
    datos.push(['Fecha', formatearFecha(error.fecha)]);
    return {
      titulo: error.tipo ?? TITULOS[error.status] ?? (error.status >= 500 ? 'Error del servidor' : 'Error'),
      mensaje: error.message,
      datos,
      errores: error.errores,
      tecnico: error.detalle,
    };
  }
  if (error instanceof Error) {
    return {
      titulo: 'Error en la pantalla',
      mensaje: 'Algo falló en esta pantalla. Puedes reintentar; si se repite, comparte el detalle con soporte.',
      datos: [
        ['Error', `${error.name}: ${error.message}`],
        ['Pantalla', window.location.pathname],
        ['Fecha', formatearFecha(new Date().toISOString())],
      ],
      errores: [],
      tecnico: error.stack,
    };
  }
  return { titulo: 'Error', mensaje: String(error ?? 'Ocurrió un error inesperado'), datos: [], errores: [] };
}

/** El detalle en texto plano, para copiarlo y mandarlo a soporte. */
export function textoDelDetalle(info: InfoError): string {
  return [
    `${info.titulo}: ${info.mensaje}`,
    ...info.datos.map(([k, v]) => `${k}: ${v}`),
    ...info.errores.map((e) => `- ${e.campo || 'general'}: ${e.mensaje}`),
    info.tecnico ? `\n${info.tecnico}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function mensajeDeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

/**
 * Errores al guardar un formulario: los de cada campo se muestran debajo del campo
 * (y un aviso corto); cualquier otro error se muestra completo, con su detalle.
 * Devuelve true si eran errores de campos.
 */
export function marcarErroresDeCampos<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  campos: readonly Path<T>[],
): boolean {
  if (!(error instanceof ApiError)) return false;
  let marcados = 0;
  for (const { campo, mensaje } of error.errores) {
    if ((campos as readonly string[]).includes(campo)) {
      setError(campo as Path<T>, { type: 'server', message: mensaje });
      marcados++;
    }
  }
  return marcados > 0;
}

function formatearFecha(iso: string): string {
  const fecha = new Date(iso);
  return Number.isNaN(fecha.getTime()) ? iso : fecha.toLocaleString('es-BO');
}
