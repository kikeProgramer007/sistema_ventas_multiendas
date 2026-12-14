import { z } from 'zod';
import { montoSchema } from '../../shared/utilidades/dinero.js';
import { listadoSchema } from '../../shared/utilidades/paginacion.js';
import { listaDeSchema, listaIdsSchema } from '../../shared/validaciones/listas.js';
import { formatoSchema } from '../../shared/exportacion/exportacion.types.js';
import { METODOS_PAGO, type MetodoPago } from '../../shared/utilidades/pago-mixto.js';

export const METODOS_GASTO = METODOS_PAGO;
export type MetodoGasto = MetodoPago;
export const NOMBRE_METODO: Record<MetodoGasto, string> = { efectivo: 'Efectivo (de la caja)', qr: 'QR', mixto: 'Mixto' };

// POST /api/gastos
export const crearGastoSchema = z.object({
  categoriaId: z.coerce.number({ error: 'Elige la categoría' }).int().min(1, 'Elige la categoría'),
  descripcion: z.string({ error: 'Describe el gasto' }).trim().min(3, 'Describe el gasto (mínimo 3 caracteres)').max(200, 'Máximo 200 caracteres'),
  monto: montoSchema('Ingresa el monto').refine((c) => c > 0, 'El monto debe ser mayor a 0'),
  metodo: z.enum(METODOS_GASTO, { error: 'Elige cómo se pagó: efectivo, QR o mixto' }),
  // Solo en mixto: lo pagado por QR (el resto es efectivo de la caja)
  montoQr: montoSchema('Monto QR no válido').optional(),
});
export type CrearGastoDto = z.infer<typeof crearGastoSchema>;

// GET /api/gastos?estado&categoriaIds&metodos&usuarioIds&desde&hasta&q
export const listadoGastosSchema = listadoSchema.extend({
  estado: z.enum(['todos', 'validos', 'anulados'], { error: 'Estado no válido' }).optional().default('todos'),
  categoriaIds: listaIdsSchema('Categoría no válida'),
  metodos: listaDeSchema(METODOS_GASTO, 'Forma de pago no válida'),
  turnoId: z.coerce.number().int().nonnegative().optional(),
  usuarioIds: listaIdsSchema('Usuario no válido'),
  desde: z.iso.date('Fecha no válida').optional(),
  hasta: z.iso.date('Fecha no válida').optional(),
});
export type ListadoGastosQuery = z.infer<typeof listadoGastosSchema>;

export const exportarGastosSchema = listadoGastosSchema.extend({ formato: formatoSchema });
export type ExportarGastosQuery = z.infer<typeof exportarGastosSchema>;

export const MOTIVOS_ANULAR_GASTO = ['Registrado dos veces', 'Monto o categoría equivocada', 'El gasto no se realizó', 'Dinero devuelto', 'Otro'] as const;

export const anularGastoSchema = z.object({
  tipo: z.enum(MOTIVOS_ANULAR_GASTO, { error: 'Elige el motivo de la anulación' }),
  descripcion: z.string({ error: 'Describe qué pasó' }).trim().min(5, 'Describe qué pasó (mínimo 5 caracteres)').max(150, 'Máximo 150 caracteres'),
});
export type AnularGastoDto = z.infer<typeof anularGastoSchema>;

export const categoriaGastoSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(80, 'Máximo 80 caracteres'),
});
export type CategoriaGastoDto = z.infer<typeof categoriaGastoSchema>;
