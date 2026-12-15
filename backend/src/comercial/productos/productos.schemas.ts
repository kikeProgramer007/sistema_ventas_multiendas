import { z } from 'zod';
import { montoSchema } from '../../shared/utilidades/dinero.js';
import { listadoSchema } from '../../shared/utilidades/paginacion.js';
import { formatoSchema } from '../../shared/exportacion/exportacion.types.js';
import { listaIdsSchema } from '../../shared/validaciones/listas.js';
import { EMPAQUES } from './empaques.js';

const idRef = (mensaje: string) => z.coerce.number({ error: mensaje }).int().min(1, mensaje);

const cantidad = (mensaje = 'Ingresa la cantidad') =>
  z.coerce.number({ error: mensaje }).int('La cantidad debe ser un número entero');

const productoBase = z.object({
  repuesto:z.object({marca:z.string().trim().max(500),parte:z.string().trim().max(500),oem:z.string().trim().max(500),ubicacion:z.string().trim().max(500),procedencia:z.string().trim().max(500),medidas:z.string().trim().max(200).default(''),articulo:z.string().trim().max(2000).default(''),referencias:z.string().trim().max(1000),aplicaciones:z.string().trim().max(500)}).optional(),
  codigo: z.string({ error: 'Ingresa el código' }).trim().min(1, 'Ingresa el código').max(50),
  descripcion: z
    .string({ error: 'Ingresa el nombre del producto' })
    .trim()
    .min(1, 'Ingresa el nombre del producto')
    .max(200),
  // Nombre genérico o principio activo (opcional): "Ibuprofeno" para Mebidox.
  nombreGenerico: z.string({ error: 'Nombre genérico no válido' }).trim().max(150, 'Máximo 150 caracteres').optional().default(''),
  // Precio de venta de una unidad
  precio: montoSchema('Ingresa un precio válido (máximo 2 decimales)').refine((c) => c > 0, {
    message: 'El precio debe ser mayor a 0',
  }),
  // Precio de compra de una unidad (0 si todavía no se conoce)
  precioCompra: montoSchema('Ingresa un precio de compra válido').optional().default(0),
  stockMinimo: cantidad('Ingresa el stock mínimo').min(0, 'No puede ser negativo').max(100_000).optional().default(10),
  // 0 = solo por unidad. Mayor a 1 = también se vende el empaque.
  unidadesPorTira: cantidad('Ingresa las unidades del empaque').min(0, 'No puede ser negativo').max(10_000).optional().default(0),
  precioTira: montoSchema('Precio del empaque no válido')
    .refine((c) => c > 0, 'El precio del empaque debe ser mayor a 0')
    .nullable()
    .optional()
    .default(null),
  empaque: z.enum(EMPAQUES, { error: 'Empaque no válido' }).optional().default('TIRA'),
  tipoId: idRef('Selecciona el tipo'),
  presentacionId: idRef('Selecciona la presentación'),
  laboratorioId: idRef('Selecciona el laboratorio').optional(),
});
const MENSAJE_EMPAQUE = 'Para vender por empaque, indica más de 1 unidad y el precio del empaque';

export const productoSchema = productoBase.refine(validarTira, { path: ['precioTira'], message: MENSAJE_EMPAQUE });
export type ProductoDto = z.infer<typeof productoSchema>;

/** El empaque solo existe si trae más de una unidad y tiene precio. */
export function validarTira(dto: { unidadesPorTira: number; precioTira: number | null }) {
  const vende = dto.unidadesPorTira > 1;
  return vende ? dto.precioTira !== null : dto.precioTira === null && dto.unidadesPorTira === 0;
}

// El producto se crea sin stock: la mercadería entra con Nueva compra (o, en la carga inicial, con la importación).
export const crearProductoSchema = productoBase.refine(validarTira, { path: ['precioTira'], message: MENSAJE_EMPAQUE });
export type CrearProductoDto = z.infer<typeof crearProductoSchema>;

export const listadoProductosSchema = listadoSchema.extend({
  alerta: z.enum(['agotados', 'stock_bajo']).optional(),
  stock: z.enum(['agotados', 'stock_bajo', 'con_stock'], { error: 'Estado de stock no válido' }).optional(),
  tipoIds: listaIdsSchema('Tipo no válido'),
  presentacionIds: listaIdsSchema('Presentación no válida'),
  laboratorioIds: listaIdsSchema('Laboratorio no válido'),
});
export type ListadoProductosQuery = z.infer<typeof listadoProductosSchema>;

export const exportarProductosSchema = listadoProductosSchema.extend({ formato: formatoSchema });
export type ExportarProductosQuery = z.infer<typeof exportarProductosSchema>;

export const ajusteSchema = z.object({
  cantidad: cantidad()
    .min(-1_000_000)
    .max(1_000_000)
    .refine((c) => c !== 0, 'La cantidad no puede ser 0'),
  motivo: z.string({ error: 'Escribe el motivo' }).trim().min(5, 'Explica el motivo (mínimo 5 caracteres)').max(200),
});
export type AjusteDto = z.infer<typeof ajusteSchema>;

/** Vista previa del ajuste: ?cantidad=-5 (0 = sin cambios). */
export const vistaAjusteSchema = z.object({ cantidad: cantidad().min(-1_000_000).max(1_000_000) });
export type VistaAjusteQuery = z.infer<typeof vistaAjusteSchema>;
