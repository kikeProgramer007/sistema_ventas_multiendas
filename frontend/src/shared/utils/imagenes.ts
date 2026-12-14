// Reduce una foto en el navegador antes de subirla: el lado mayor queda en 800 px y se guarda
// como WEBP (o JPG si el navegador no sabe hacer WEBP). Una foto de celular de 4 MB queda en ~60 KB.
// formato 'png': conserva el fondo transparente (logos) y es un formato que el ticket puede imprimir.
export async function reducirImagen(archivo: File, ladoMaximo = 800, calidad = 0.85, formato: 'auto' | 'png' = 'auto'): Promise<Blob> {
  let imagen: ImageBitmap;
  try {
    imagen = await createImageBitmap(archivo); // respeta la orientación de la cámara
  } catch {
    throw new Error('No se pudo leer la imagen. Usa una foto JPG, PNG o WEBP.');
  }
  const escala = Math.min(1, ladoMaximo / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(imagen.width * escala));
  lienzo.height = Math.max(1, Math.round(imagen.height * escala));
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('El navegador no pudo procesar la imagen.');
  ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();

  const comoBlob = (tipo: string) => new Promise<Blob | null>((listo) => lienzo.toBlob(listo, tipo, calidad));
  if (formato === 'png') {
    const png = await comoBlob('image/png');
    if (!png) throw new Error('El navegador no pudo procesar la imagen.');
    return png;
  }
  const webp = await comoBlob('image/webp');
  if (webp && webp.type === 'image/webp') return webp;
  const jpg = await comoBlob('image/jpeg');
  if (!jpg) throw new Error('El navegador no pudo procesar la imagen.');
  return jpg;
}
