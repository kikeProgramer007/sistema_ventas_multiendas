import type { ProductoDto } from '../../../comercial/productos/productos.schemas.js';
/** "A76060, DSC6978 ,550247" → cada código por separado, sin repetir. Solo la coma separa: el guion es parte del código. */
export const listaCodigos = (s: string) => [
  ...new Set(
    s
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean),
  ),
];

export function datosRepuesto(d: NonNullable<ProductoDto['repuesto']>, editar = false,compatibles=true) {
  const { referencias, aplicaciones, marca, ubicacion, ...datos } = d;
  const relacion = (nombre: string) =>
    nombre ? { connectOrCreate: { where: { nombre }, create: { nombre } } } : editar ? { disconnect: true } : undefined;
  const lista = listaCodigos;
  const reemplazar = editar ? { deleteMany: {} } : {};
  return {
    ...datos,
    marca: relacion(marca),
    ubicacion: relacion(ubicacion),
    referencias: { ...reemplazar, create: lista(referencias).map((codigo) => ({ codigo })) },
    aplicaciones: !compatibles?undefined:{
      ...reemplazar,
      create: lista(aplicaciones).map((etiqueta) => ({
        version: { connectOrCreate: { where: { etiqueta }, create: { etiqueta } } },
      })),
    },
  };
}
