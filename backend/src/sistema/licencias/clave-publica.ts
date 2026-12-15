/**
 * Clave pública del servicio de licencias de Bitsys (apilicencias.bitsys.com.bo).
 * Con ella el sistema comprueba, SIN internet, que una activación fue emitida por Bitsys.
 * No permite crear activaciones (eso requiere la clave privada, que solo tiene el servicio).
 * Si algún día cambias las claves del servicio, reemplázala aquí.
 */
const CLAVE_PUBLICA = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAWReimnwta+rK7AxzDcKniTQ+0t9mBKuPZ6+k6pjYrQY=
-----END PUBLIC KEY-----`;

/** LICENCIA_CLAVE_PUBLICA solo se usa en las pruebas automáticas. */
export function clavePublica(): string {
  return process.env.LICENCIA_CLAVE_PUBLICA || CLAVE_PUBLICA;
}

/**
 * Servicio de licencias y versiones de Bitsys. Se usa siempre esta dirección;
 * LICENCIAS_URL solo existe para las pruebas automáticas (un servidor simulado).
 */
export function urlLicencias(): string {
  return (process.env.LICENCIAS_URL || 'https://apilicencias.bitsys.com.bo').replace(/\/+$/, '');
}

/** Clave del sistema en el servicio de licencias. */
export const SISTEMA = 'farmacia';

/** Días de prueba sin activar. */
export const DIAS_PRUEBA = 30;
