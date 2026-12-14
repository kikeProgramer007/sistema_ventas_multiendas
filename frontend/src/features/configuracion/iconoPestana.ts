/** Icono de la pestaña y de la pantalla de ingreso cuando la tienda no tiene logo. */
export const MARCA_GENERICA = '/marca-generica.svg';

/** El icono de la pestaña sigue el logo guardado en Configuración. Sin logo, uno genérico. */
export function aplicarIconoPestana(logo: string | null | undefined) {
  const enlace = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!enlace) return;
  if (logo) {
    enlace.removeAttribute('type');
    enlace.href = logo;
    return;
  }
  enlace.type = 'image/svg+xml';
  enlace.href = MARCA_GENERICA;
}
