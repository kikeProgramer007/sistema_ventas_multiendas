import { z } from 'zod';
import { montoSchema } from '../../shared/utilidades/dinero.js';
import { listadoSchema } from '../../shared/utilidades/paginacion.js';
import { formatoSchema } from '../../shared/exportacion/exportacion.types.js';
import { listaDeSchema, listaIdsSchema } from '../../shared/validaciones/listas.js';

const cantidadSchema = z.coerce
  .number({ error: 'Cantidad no válida' })
  .int('La cantidad debe ser entera')
  .min(1, 'La cantidad mínima es 1')
  .max(10000, 'Cantidad demasiado grande');

// Descuento en Bs sobre el total de la línea.
const descuentoSchema = montoSchema('Descuento no válido').optional().default(0);

// Un producto se vende por unidad, o por tira si el producto lo permite.
const itemProductoSchema = z.object({
  tipo: z.literal('producto'),
  productoId: z.coerce.number({ error: 'Producto no válido' }).int().min(1, 'Producto no válido'),
  cantidad: cantidadSchema,
  porTira: z.boolean().optional().default(false),
  // Precio que vio el cajero. Si el producto cambió de precio mientras tanto, la venta
  // se rechaza para no cobrar un monto distinto al anunciado.
  precioEsperado: montoSchema('Precio no válido').optional(),
  descuento: descuentoSchema,
});

// Un servicio (consulta, inyectable, curación...) no tiene stock; el precio se puede ajustar al cobrar.
const itemServicioSchema = z.object({
  tipo: z.literal('servicio'),
  servicioId: z.coerce.number({ error: 'Servicio no válido' }).int().min(1, 'Servicio no válido'),
  cantidad: cantidadSchema.optional().default(1),
  precio: montoSchema('Precio no válido').refine((c) => c > 0, 'El precio del servicio debe ser mayor a 0'),
  descuento: descuentoSchema,
});

export const crearVentaSchema = z.object({
  clienteId: z.coerce.number().int().min(1).optional().default(1),
  items: z
    .array(z.discriminatedUnion('tipo', [itemProductoSchema, itemServicioSchema]), { error: 'Agrega productos a la venta' })
    .min(1, 'Agrega al menos un producto o servicio')
    .max(200),
  pago: z
    .object({
      metodo: z.enum(['efectivo', 'qr', 'mixto'], { error: 'Forma de pago no válida' }),
      // Solo en pago mixto: cuánto se pagó por QR (el resto es efectivo)
      qr: montoSchema('Monto QR no válido').optional().default(0),
    })
    .optional()
    .default({ metodo: 'efectivo', qr: 0 }),
  // Efectivo que entregó el cliente, para calcular el cambio
  importeRecibido: montoSchema('Importe recibido no válido').nullable().optional().default(null),
});
export type CrearVentaDto = z.infer<typeof crearVentaSchema>;

export const buscarSchema = z.object({ q: z.string().trim().max(100).optional().default('') });
export type BuscarQuery = z.infer<typeof buscarSchema>;

export const listadoVentasSchema = listadoSchema.extend({
  desde: z.iso.date('Fecha no válida').optional(),
  hasta: z.iso.date('Fecha no válida').optional(),
  // todas = válidas + anuladas (las anuladas se muestran marcadas y no suman al total)
  estado: z.enum(['todas', 'validas', 'anuladas'], { error: 'Estado no válido' }).optional().default('todas'),
  // Varios valores: ?metodos=efectivo,qr&usuarioIds=2,5
  metodos: listaDeSchema(['efectivo', 'qr', 'mixto'], 'Forma de pago no válida'),
  usuarioIds: listaIdsSchema('Vendedor no válido'),
  clienteId: z.coerce.number({ error: 'Cliente no válido' }).int().min(1).optional(),
});
export type ListadoVentasQuery = z.infer<typeof listadoVentasSchema>;

// GET /api/ventas/exportar?formato=pdf&...mismos filtros del listado
export const exportarVentasSchema = listadoVentasSchema.extend({ formato: formatoSchema });
export type ExportarVentasQuery = z.infer<typeof exportarVentasSchema>;

// Motivos de anulación: se elige uno de la lista y se describe qué pasó.
export const MOTIVOS_ANULAR_VENTA = [
  'Devolución del cliente',
  'Cambio por otro producto',
  'Error al registrar la venta',
  'Venta duplicada',
  'Otro',
] as const;

export const anularVentaSchema = z.object({
  tipo: z.enum(MOTIVOS_ANULAR_VENTA, { error: 'Elige el motivo de la anulación' }),
  descripcion: z
    .string({ error: 'Describe qué pasó' })
    .trim()
    .min(5, 'Describe qué pasó (mínimo 5 caracteres)')
    .max(150, 'Máximo 150 caracteres'),
  // Si el producto vuelve en buen estado se suma al stock; si no (dañado, abierto), no.
  devolverStock: z.boolean({ error: 'Indica si los productos vuelven al inventario' }).optional().default(true),
});
export type AnularVentaDto = z.infer<typeof anularVentaSchema>;
