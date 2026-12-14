import { z } from 'zod';
import { montoSchema } from '../../shared/utilidades/dinero.js';
import { listadoSchema } from '../../shared/utilidades/paginacion.js';
import { listaDeSchema, listaIdsSchema } from '../../shared/validaciones/listas.js';
import { formatoSchema } from '../../shared/exportacion/exportacion.types.js';
import { METODOS_PAGO, type MetodoPago } from '../../shared/utilidades/pago-mixto.js';

export const METODOS_INGRESO = METODOS_PAGO;
export type MetodoIngreso = MetodoPago;
export const NOMBRE_METODO: Record<MetodoIngreso, string> = { efectivo: 'Efectivo (a la caja)', qr: 'QR', mixto: 'Mixto' };

// POST /api/ingresos
export const crearIngresoSchema = z.object({
  categoriaId: z.coerce.number({ error: 'Elige la categoría' }).int().min(1, 'Elige la categoría'),
  descripcion: z.string({ error: 'Describe el ingreso' }).trim().min(3, 'Describe el ingreso (mínimo 3 caracteres)').max(200, 'Máximo 200 caracteres'),
  monto: montoSchema('Ingresa el monto').refine((c) => c > 0, 'El monto debe ser mayor a 0'),
  metodo: z.enum(METODOS_INGRESO, { error: 'Elige cómo se recibió: efectivo, QR o mixto' }),
  // Solo en mixto: lo recibido por QR (el resto es efectivo a la caja)
  montoQr: montoSchema('Monto QR no válido').optional(),
});
export type CrearIngresoDto = z.infer<typeof crearIngresoSchema>;

// GET /api/ingresos?estado&categoriaIds&metodos&usuarioIds&desde&hasta&q
export const listadoIngresosSchema = listadoSchema.extend({
  estado: z.enum(['todos', 'validos', 'anulados'], { error: 'Estado no válido' }).optional().default('todos'),
  categoriaIds: listaIdsSchema('Categoría no válida'),
  metodos: listaDeSchema(METODOS_INGRESO, 'Forma de pago no válida'),
  turnoId: z.coerce.number().int().nonnegative().optional(),
  usuarioIds: listaIdsSchema('Usuario no válido'),
  desde: z.iso.date('Fecha no válida').optional(),
  hasta: z.iso.date('Fecha no válida').optional(),
});
export type ListadoIngresosQuery = z.infer<typeof listadoIngresosSchema>;

export const exportarIngresosSchema = listadoIngresosSchema.extend({ formato: formatoSchema });
export type ExportarIngresosQuery = z.infer<typeof exportarIngresosSchema>;

export const MOTIVOS_ANULAR_INGRESO = ['Registrado dos veces', 'Monto o categoría equivocada', 'El ingreso no se recibió', 'Dinero devuelto', 'Otro'] as const;

export const anularIngresoSchema = z.object({
  tipo: z.enum(MOTIVOS_ANULAR_INGRESO, { error: 'Elige el motivo de la anulación' }),
  descripcion: z.string({ error: 'Describe qué pasó' }).trim().min(5, 'Describe qué pasó (mínimo 5 caracteres)').max(150, 'Máximo 150 caracteres'),
});
export type AnularIngresoDto = z.infer<typeof anularIngresoSchema>;

export const categoriaIngresoSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(80, 'Máximo 80 caracteres'),
});
export type CategoriaIngresoDto = z.infer<typeof categoriaIngresoSchema>;
