import type { EnlaceAcceso } from './api';

/**
 * Enlaces para compartir la dirección del sistema (fila "Compartir en", como en Facebook).
 * Se comparte directamente la dirección base del sistema (ej: http://192.168.100.23:3000/).
 */

const cod = encodeURIComponent;

/** Texto corto que acompaña al enlace en WhatsApp, Telegram y correo. */
export function textoCompartir(e: EnlaceAcceso): string {
  return `${e.farmacia} - Acceso al sistema`;
}

/** Texto + dirección, en una sola línea para que el enlace quede clicable. */
export function textoConEnlace(e: EnlaceAcceso): string {
  return `${textoCompartir(e)}: ${e.url}`;
}

export const enlacesCompartir = {
  /** Abre WhatsApp (app o web) para elegir el contacto o grupo, con el texto listo. */
  whatsapp: (e: EnlaceAcceso) => `https://wa.me/?text=${cod(textoConEnlace(e))}`,
  /** Abre Telegram para elegir el chat. */
  telegram: (e: EnlaceAcceso) => `https://t.me/share/url?url=${cod(e.url)}&text=${cod(textoCompartir(e))}`,
  /** Abre el programa de correo con el asunto y el enlace. */
  correo: (e: EnlaceAcceso) => `mailto:?subject=${cod(textoCompartir(e))}&body=${cod(`Entra al sistema desde esta dirección:\n${e.url}`)}`,
  /** Messenger solo permite compartir directo desde la app del celular. */
  messengerMovil: (e: EnlaceAcceso) => `fb-messenger://share/?link=${cod(e.url)}`,
};

/** Messenger en PC no tiene "compartir" sin una app de Facebook: se copia el enlace y se abre messenger.com. */
export const MESSENGER_WEB = 'https://www.messenger.com/';

export function esCelular(): boolean {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

/** "Más opciones": el menú de compartir de Windows / Android / iPhone (solo existe en https o localhost). */
export function puedeCompartirNativo(): boolean {
  return typeof navigator.share === 'function';
}
