import { z } from 'zod';
import { listaDeSchema, listaIdsSchema } from '../../shared/validaciones/listas.js';
import { formatoSchema } from '../../shared/exportacion/exportacion.types.js';

export const periodoSchema = z
  .object({
    desde: z.iso.date('Fecha "desde" no válida'),
    hasta: z.iso.date('Fecha "hasta" no válida'),
  })
  .refine((p) => p.desde <= p.hasta, { path: ['hasta'], message: '"Hasta" debe ser igual o posterior a "desde"' })
  .refine((p) => diasEntre(p.desde, p.hasta) <= 366, { path: ['hasta'], message: 'El período máximo es de un año' });
export type PeriodoQuery = z.infer<typeof periodoSchema>;

export const cierresSchema = periodoSchema.safeExtend({
  usuarioIds: listaIdsSchema('Cajero no válido'),
  resultado: z.enum(['todos', 'cuadra', 'faltante', 'sobrante']).default('todos'),
  q: z.string().trim().max(100).default(''),
});
export type CierresQuery = z.infer<typeof cierresSchema>;
export const exportarCierresSchema = cierresSchema.safeExtend({ formato: formatoSchema });
export type ExportarCierresQuery = z.infer<typeof exportarCierresSchema>;

function diasEntre(desde: string, hasta: string) {
  return (Date.parse(hasta) - Date.parse(desde)) / 86_400_000;
}

export const rotacionSchema = z
  .object({
    desde: z.iso.date('Fecha "desde" no válida'),
    hasta: z.iso.date('Fecha "hasta" no válida'),
    // Para cuántos días de venta se sugiere comprar (por defecto 30)
    objetivo: z.coerce.number().int().min(1).max(365).optional().default(30),
  })
  .refine((p) => p.desde <= p.hasta, { path: ['hasta'], message: '"Hasta" debe ser igual o posterior a "desde"' })
  .refine((p) => diasEntre(p.desde, p.hasta) <= 366, { path: ['hasta'], message: 'El período máximo es de un año' });
export type RotacionQuery = z.infer<typeof rotacionSchema>;

export const anioSchema = z.object({
  anio: z.coerce.number({ error: 'Año no válido' }).int().min(2000, 'Año no válido').max(2100, 'Año no válido'),
});
export type AnioQuery = z.infer<typeof anioSchema>;

// GET /api/reportes/productos-vendidos?desde&hasta&tipo=todos|productos|servicios&usuarioIds=1,2&q=texto
export const productosVendidosSchema = z
  .object({
    desde: z.iso.date('Fecha "desde" no válida'),
    hasta: z.iso.date('Fecha "hasta" no válida'),
    tipo: z.enum(['todos', 'productos', 'servicios'], { error: 'Tipo no válido' }).optional().default('todos'),
    usuarioIds: listaIdsSchema('Vendedor no válido'),
    q: z.string().trim().max(100).optional().default(''),
  })
  .refine((p) => p.desde <= p.hasta, { path: ['hasta'], message: '"Hasta" debe ser igual o posterior a "desde"' })
  .refine((p) => diasEntre(p.desde, p.hasta) <= 366, { path: ['hasta'], message: 'El período máximo es de un año' });
export type ProductosVendidosQuery = z.infer<typeof productosVendidosSchema>;

export const exportarProductosVendidosSchema = productosVendidosSchema.and(z.object({ formato: formatoSchema }));
export type ExportarProductosVendidosQuery = z.infer<typeof exportarProductosVendidosSchema>;

// GET /api/reportes/detalle-ventas?desde&hasta&usuarioIds=1,2&metodos=efectivo,qr,mixto -> una fila por venta (sin anuladas)
export const detalleVentasSchema = z
  .object({
    desde: z.iso.date('Fecha "desde" no válida'),
    hasta: z.iso.date('Fecha "hasta" no válida'),
    usuarioIds: listaIdsSchema('Usuario no válido'),
    metodos: listaDeSchema(['efectivo', 'qr', 'mixto'], 'Forma de pago no válida'),
  })
  .refine((p) => p.desde <= p.hasta, { path: ['hasta'], message: '"Hasta" debe ser igual o posterior a "desde"' })
  .refine((p) => diasEntre(p.desde, p.hasta) <= 366, { path: ['hasta'], message: 'El período máximo es de un año' });
export type DetalleVentasQuery = z.infer<typeof detalleVentasSchema>;

export const exportarDetalleVentasSchema = detalleVentasSchema.and(z.object({ formato: formatoSchema }));
export type ExportarDetalleVentasQuery = z.infer<typeof exportarDetalleVentasSchema>;
