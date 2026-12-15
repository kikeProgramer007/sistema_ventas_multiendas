import { verify } from 'node:crypto';

/**
 * Contenido del certificado de activación (mismo formato que el servicio de licencias).
 *
 * v1 (lo vendido hasta ahora): pago único, atado al equipo, sin vencimiento.
 * v2: agrega modalidad, plan y vencimiento. Sirve para las dos formas de venta:
 *   - PERPETUA: igual que v1 (vence = null).
 *   - SUSCRIPCION: lo emite el panel de cuentas con cada pago; vence al terminar el período pagado
 *     (ya con los días de gracia incluidos). Se puede atar a la instalación en lugar del equipo,
 *     porque en la nube el "equipo" es el servidor de Bitsys.
 */
export interface ContenidoCertificado {
  v: 1 | 2;
  sistema: string;
  serial: string;
  empresa: string;
  equipo: string;
  emitido: string;
  modalidad?: 'PERPETUA' | 'SUSCRIPCION';
  plan?: string;
  /** Fecha ISO hasta la que vale. null o ausente = no vence. */
  vence?: string | null;
  /** Si viene, el certificado se ata a esta instalación (configuracion.instalacion_id) y no al equipo. */
  instalacion?: string;
}

/** base64url(contenido) + "." + base64url(firma Ed25519). Devuelve el contenido si la firma es válida. */
export function verificarCertificado(certificado: string, clavePublica: string): ContenidoCertificado | null {
  const [datos, firma] = certificado.trim().split('.');
  if (!datos || !firma) return null;
  try {
    const bytes = Buffer.from(datos, 'base64url');
    if (!verify(null, bytes, clavePublica, Buffer.from(firma, 'base64url'))) return null;
    const c = JSON.parse(bytes.toString('utf8')) as ContenidoCertificado;
    if (!c || (c.v !== 1 && c.v !== 2) || typeof c.equipo !== 'string' || typeof c.sistema !== 'string') return null;
    if (c.v === 2) {
      if (c.modalidad !== undefined && c.modalidad !== 'PERPETUA' && c.modalidad !== 'SUSCRIPCION') return null;
      if (c.vence != null && Number.isNaN(Date.parse(c.vence))) return null;
      if (c.modalidad === 'SUSCRIPCION' && !c.vence) return null; // una suscripción siempre vence
    }
    return c;
  } catch {
    return null;
  }
}

/** Fecha de vencimiento o null si es perpetuo (v1 o PERPETUA). */
export function venceCertificado(c: ContenidoCertificado): Date | null {
  return c.v === 2 && c.vence ? new Date(c.vence) : null;
}

/** Modalidad efectiva (los v1 son perpetuos). */
export function modalidadCertificado(c: ContenidoCertificado): 'PERPETUA' | 'SUSCRIPCION' {
  return c.v === 2 && c.modalidad === 'SUSCRIPCION' ? 'SUSCRIPCION' : 'PERPETUA';
}
