import { z } from 'zod';

// Parámetros de listado: ?q=texto&pagina=1&porPagina=10&orden=nombre&dir=desc
export const direccionSchema = z.enum(['asc', 'desc'], { error: 'Dirección no válida: usa asc o desc' });
export type Direccion = z.infer<typeof direccionSchema>;

export const listadoSchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  pagina: z.coerce.number({ error: 'Página no válida' }).int('Página no válida').min(1, 'La página empieza en 1').optional().default(1),
  porPagina: z.coerce
    .number({ error: 'Cantidad por página no válida' })
    .int('Cantidad por página no válida')
    .min(1, 'Mínimo 1 por página')
    .max(100, 'Máximo 100 por página').optional().default(10),
  /** Columna por la que ordenar (cada listado define cuáles acepta; otra cualquiera se ignora). */
  orden: z.string().trim().max(40).optional(),
  dir: direccionSchema.optional().default('asc'),
});
export type ListadoQuery = z.infer<typeof listadoSchema>;

export function paginar<T>(datos: T[], total: number, query: ListadoQuery) {
  return {
    datos,
    total,
    pagina: query.pagina,
    porPagina: query.porPagina,
    paginas: Math.max(1, Math.ceil(total / query.porPagina)),
  };
}

/**
 * Arma el orderBy de Prisma para un listado ordenable por columna.
 * Solo se aceptan las columnas de `columnas` (lista blanca); sin orden o con una desconocida
 * se usa `predeterminado`. Siempre desempata por id (misma dirección) para que la paginación sea estable.
 *
 *   orderBy: ordenListado(query, { nombre: (d) => ({ nombre: d }), cliente: (d) => ({ cliente: { nombre: d } }) }, [{ id: 'desc' }])
 */
export function ordenListado<O>(
  query: { orden?: string; dir: Direccion },
  columnas: Record<string, (dir: Direccion) => O>,
  predeterminado: O[],
): O[] {
  const { orden, dir } = query;
  if (!orden || !Object.hasOwn(columnas, orden)) return predeterminado;
  return [columnas[orden](dir), { id: dir } as O];
}
