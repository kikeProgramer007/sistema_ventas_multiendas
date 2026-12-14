// Cliente HTTP único para hablar con el backend (/api).
// - Agrega el token de sesión a cada petición.
// - Convierte los errores del backend en ApiError con mensajes listos para mostrar.
// - Si la sesión expira (401), avisa a la app para volver al login.

import { tokenStorage } from './tokenStorage';

export interface ErrorDeCampo {
  campo: string;
  mensaje: string;
}

/** Datos extra que manda el backend con cada error (ver ErroresFilter en el backend). */
export interface DetalleApi {
  errores?: ErrorDeCampo[];
  /** Código de negocio que manda el backend en algunos errores (ej: "PRECIO_CAMBIO"). */
  codigo?: string;
  /** Tipo de error para el título (ej: "No se puede completar"). */
  tipo?: string;
  /** Información técnica: se muestra plegada en "Ver detalle". */
  detalle?: string;
  /** Referencia para buscar el error en el registro del servidor. */
  referencia?: string;
  metodo?: string;
  ruta?: string;
  fecha?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly errores: ErrorDeCampo[];
  readonly codigo?: string;
  readonly tipo?: string;
  readonly detalle?: string;
  readonly referencia?: string;
  readonly metodo?: string;
  readonly ruta?: string;
  readonly fecha: string;

  constructor(status: number, message: string, extra: DetalleApi = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errores = extra.errores ?? [];
    this.codigo = extra.codigo;
    this.tipo = extra.tipo;
    this.detalle = extra.detalle;
    this.referencia = extra.referencia;
    this.metodo = extra.metodo;
    this.ruta = extra.ruta;
    this.fecha = extra.fecha ?? new Date().toISOString();
  }
}

export const SESION_EXPIRADA = 'auth:sesion-expirada';
/** Terminó el período de prueba: la app vuelve a leer la licencia y muestra la pantalla de activación. */
export const LICENCIA_VENCIDA = 'licencia:vencida';

type Query = Record<string, string | number | boolean | null | undefined>;

interface Opciones {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Archivo que se envía tal cual (ej: un audio). Excluye a body. */
  archivo?: Blob;
  query?: Query;
  signal?: AbortSignal;
}

const BASE_URL = '/api';

export async function http<T>(ruta: string, opciones: Opciones = {}): Promise<T> {
  const { method = 'GET', body, archivo, query, signal } = opciones;
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = tokenStorage.leer();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (archivo) headers['Content-Type'] = 'application/octet-stream';
  else if (body !== undefined) headers['Content-Type'] = 'application/json';

  let respuesta: Response;
  try {
    respuesta = await fetch(BASE_URL + ruta + aQueryString(query), {
      method,
      headers,
      body: archivo ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'No se pudo conectar con el servidor. Revisa tu conexión.', {
      tipo: 'Sin conexión',
      metodo: method,
      ruta: BASE_URL + ruta,
      detalle: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    });
  }

  const datos = await leerJson(respuesta);
  if (respuesta.ok) return datos as T;

  if (respuesta.status === 401 && token) {
    tokenStorage.borrar();
    window.dispatchEvent(new Event(SESION_EXPIRADA));
  }
  if (respuesta.status === 402) window.dispatchEvent(new Event(LICENCIA_VENCIDA));
  throw errorDeRespuesta(respuesta, datos, method, ruta, 'Ocurrió un error inesperado');
}

// Arma el ApiError con todo lo que mandó el backend (o lo que se sabe si no mandó JSON).
function errorDeRespuesta(respuesta: Response, datos: unknown, metodo: string, ruta: string, porDefecto: string): ApiError {
  const cuerpo = datos && typeof datos === 'object' ? (datos as Record<string, unknown>) : {};
  const texto = (clave: string) => (typeof cuerpo[clave] === 'string' ? (cuerpo[clave] as string) : undefined);
  return new ApiError(respuesta.status, extraerMensaje(datos) ?? porDefecto, {
    errores: extraerErrores(datos),
    codigo: texto('codigo'),
    tipo: texto('error'),
    detalle: texto('detalle') ?? (datos === null ? `El servidor respondió ${respuesta.status} ${respuesta.statusText} sin datos.` : undefined),
    referencia: texto('referencia'),
    metodo: texto('metodo') ?? metodo,
    ruta: texto('ruta') ?? BASE_URL + ruta.split('?')[0],
    fecha: texto('fecha'),
  });
}

function aQueryString(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [clave, valor] of Object.entries(query)) {
    if (valor !== undefined && valor !== null && valor !== '') params.set(clave, String(valor));
  }
  const texto = params.toString();
  return texto ? `?${texto}` : '';
}

async function leerJson(respuesta: Response): Promise<unknown> {
  const texto = await respuesta.text();
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

function extraerMensaje(datos: unknown): string | undefined {
  if (datos && typeof datos === 'object' && 'message' in datos) {
    const { message } = datos as { message: unknown };
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join('. ');
  }
  return undefined;
}

function extraerErrores(datos: unknown): ErrorDeCampo[] {
  if (datos && typeof datos === 'object' && 'errores' in datos) {
    const { errores } = datos as { errores: unknown };
    if (Array.isArray(errores)) return errores as ErrorDeCampo[];
  }
  return [];
}

/** Descarga un archivo protegido (ej: ticket PDF) con el token de sesión. */
export async function httpArchivo(ruta: string): Promise<Blob> {
  const token = tokenStorage.leer();
  const respuesta = await fetch(BASE_URL + ruta, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!respuesta.ok) {
    const datos = await leerJson(respuesta);
    throw errorDeRespuesta(respuesta, datos, 'GET', ruta, 'No se pudo descargar el archivo');
  }
  return respuesta.blob();
}
