/**
 * Copia un texto al portapapeles.
 * navigator.clipboard solo funciona en https o en localhost: desde otra PC (http://172.30.4.x:3000)
 * no existe, así que se usa el método clásico con un campo de texto temporal.
 */
export async function copiarTexto(texto: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {
      /* se intenta con el método clásico */
    }
  }
  const campo = document.createElement('textarea');
  campo.value = texto;
  campo.setAttribute('readonly', '');
  campo.style.position = 'fixed';
  campo.style.opacity = '0';
  document.body.appendChild(campo);
  campo.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    campo.remove();
  }
}
