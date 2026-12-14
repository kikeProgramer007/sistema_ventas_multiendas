/**
 * WhatsApp de Bitsys para la activación sin internet (solo dígitos, con código de país, ej: 59171234567).
 * Vacío = WhatsApp deja elegir el contacto.
 */
export const WHATSAPP_BITSYS = '59161335228';

export function enlaceWhatsApp(texto: string): string {
  return `https://wa.me/${WHATSAPP_BITSYS}?text=${encodeURIComponent(texto)}`;
}
