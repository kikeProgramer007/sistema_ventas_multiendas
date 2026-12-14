import { z } from 'zod';
import { montoSchema } from '../../shared/utilidades/dinero.js';
import { listadoSchema } from '../../shared/utilidades/paginacion.js';
import { formatoSchema } from '../../shared/exportacion/exportacion.types.js';
import { listaIdsSchema } from '../../shared/validaciones/listas.js';
const fechaOpcional = (msg: string) =>
  z
    .union([z.iso.date(msg), z.literal(''), z.null()])
    .optional()
    .default(null)
    .transform((v) => (v === '' || v === undefined ? null : v));

/** Formas de pago de una compra (las mismas de la venta). */
export const METODOS_PAGO_COMPRA = ['efectivo', 'qr', 'mixto'] as const;
export type MetodoPagoCompra = (typeof METODOS_PAGO_COMPRA)[number];

const itemSchema = z.object({
  productoId: z.coerce.number({ error: 'Producto no válido' }).int().min(1, 'Producto no válido'),
  cantidad: z.coerce.number({ error: 'Ingresa la cantidad' }).int('La cantidad debe ser un número entero').min(1, 'La cantidad mínima es 1').max(1_000_000),
  // Costo por UNIDAD
  costo: montoSchema('Ingresa un costo válido').optional().default(0),
  // Cada línea de ingreso es un lote: otra fecha de vencimiento = otro lote del mismo producto.
  vencimiento: fechaOpcional('Fecha de vencimiento no válida'),
  fabricado: fechaOpcional('Fecha de fabricación no válida'),
  comprado: fechaOpcional('Fecha de compra no válida'),
  numero: z.string().trim().max(50, 'Máximo 50 caracteres').optional().default(''),
  precioVenta: montoSchema('Precio de venta no válido')
    .refine((c) => c > 0, 'El precio de venta debe ser mayor a 0')
    .nullable()
    .optional()
    .default(null),
});

export const crearCompraSchema = z.object({
  proveedorId: z.coerce.number({ error: 'Proveedor no válido' }).int().min(1, 'Proveedor no válido').nullable().optional().default(null),
  documento: z.string().trim().max(50, 'Máximo 50 caracteres').optional().default(''),
  observacion: z.string().trim().max(300, 'Máximo 300 caracteres').optional().default(''),
  // Fecha de la compra (aaaa-mm-dd). Se aplica a la cabecera y, si el ítem no trae comprado, a cada lote.
  fecha: z.iso.date('Fecha de compra no válida').optional(),
  items: z.array(itemSchema, { error: 'Agrega productos a la compra' }).min(1, 'Agrega al menos un producto').max(300),
  // Forma de pago. En "mixto" se indica cuánto fue en efectivo; el resto es QR.
  metodoPago: z.enum(METODOS_PAGO_COMPRA, { error: 'Elige la forma de pago: efectivo, QR o mixto' }).optional().default('efectivo'),
  pagoEfectivo: montoSchema('Ingresa cuánto se pagó en efectivo').optional(),
  // Switch de la compra: el efectivo sale de la caja de quien registra. Solo vale si Configuración > Control de caja lo habilita.
  descontarDeCaja: z.boolean({ error: 'Valor no válido' }).optional().default(false),
});
export type CrearCompraDto = z.infer<typeof crearCompraSchema>;

export const listadoComprasSchema = listadoSchema.extend({
  desde: z.iso.date('Fecha no válida').optional(),
  hasta: z.iso.date('Fecha no válida').optional(),
  estado: z.enum(['todas', 'validas', 'anuladas'], { error: 'Estado no válido' }).optional().default('todas'),
  // Varios valores: ?proveedorIds=1,3&usuarioIds=2
  proveedorIds: listaIdsSchema('Proveedor no válido'),
  usuarioIds: listaIdsSchema('Usuario no válido'),
});
export type ListadoComprasQuery = z.infer<typeof listadoComprasSchema>;

// GET /api/compras/exportar?formato=pdf&...mismos filtros del listado
export const exportarComprasSchema = listadoComprasSchema.extend({ formato: formatoSchema });
export type ExportarComprasQuery = z.infer<typeof exportarComprasSchema>;

// Motivos de anulación: se elige uno de la lista y se describe qué pasó.
export const MOTIVOS_ANULAR_COMPRA = [
  'Compra registrada dos veces',
  'Error en cantidades o costos',
  'Producto o proveedor equivocado',
  'Mercadería devuelta al proveedor',
  'Otro',
] as const;

export const anularCompraSchema = z.object({
  tipo: z.enum(MOTIVOS_ANULAR_COMPRA, { error: 'Elige el motivo de la anulación' }),
  descripcion: z
    .string({ error: 'Describe qué pasó' })
    .trim()
    .min(5, 'Describe qué pasó (mínimo 5 caracteres)')
    .max(150, 'Máximo 150 caracteres'),
});
export type AnularCompraDto = z.infer<typeof anularCompraSchema>;

export const buscarSchema = z.object({ q: z.string().trim().max(100).optional().default('') });
export type BuscarQuery = z.infer<typeof buscarSchema>;

// Con proveedor: lo que ya se le compró va primero (y sin texto, se sugiere eso).
export const buscarProductosCompraSchema = buscarSchema.extend({
  proveedorId: z.coerce.number().int().min(1).optional(),
});
export type BuscarProductosCompraQuery = z.infer<typeof buscarProductosCompraSchema>;
