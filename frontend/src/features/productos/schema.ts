import { z } from 'zod';
import type { Producto, ProductoPayload } from './types';
import { EMPAQUES, type Empaque } from './empaques';

const monto = (mensaje: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, mensaje);
const entero = (mensaje: string) => z.string().trim().regex(/^\d+$/, mensaje);

export const productoFormSchema = z
  .object({
    codigo: z.string().trim().min(1, 'Ingresa el código').max(50, 'Máximo 50 caracteres'),
    descripcion: z.string().trim().min(1, 'Ingresa el nombre del producto').max(200, 'Máximo 200 caracteres'),
    repuesto: z
      .object({
        marca: z.string().trim().max(500),
        parte: z.string().trim().max(500),
        oem: z.string().trim().max(500),
        ubicacion: z.string().trim().max(500),
        procedencia: z.string().trim().max(500),
        medidas: z.string().trim().max(200, 'Máximo 200 caracteres'),
        articulo: z.string().trim().max(2000, 'Máximo 2000 caracteres'),
        referencias: z.string().trim().max(1000, 'Máximo 1000 caracteres'),
        aplicaciones: z.string().trim().max(500),
      })
      .optional(),
    nombreGenerico: z.string().trim().max(150, 'Máximo 150 caracteres'),
    precioCompra: z.string(),
    precio: monto('Precio no válido (máximo 2 decimales)').refine((v) => Number(v) > 0, 'El precio debe ser mayor a 0'),
    stockMinimo: entero('Ingresa un número entero (0 o más)'),
    venderPorTira: z.boolean(),
    empaque: z.enum(EMPAQUES.map((e) => e.valor) as [Empaque, ...Empaque[]]),
    unidadesPorTira: z.string(),
    precioTira: z.string(),
    tipoId: z.string().min(1, 'Selecciona el tipo'),
    presentacionId: z.string().min(1, 'Selecciona la presentación'),
    laboratorioId: z.string(),
  })
  .superRefine((d, ctx) => {
    if (!d.repuesto && !d.laboratorioId)
      ctx.addIssue({ code: 'custom', path: ['laboratorioId'], message: 'Selecciona el laboratorio' });
    if (d.precioCompra.trim() && !/^\d{1,8}(\.\d{1,2})?$/.test(d.precioCompra.trim())) {
      ctx.addIssue({ code: 'custom', path: ['precioCompra'], message: 'Precio de compra no válido' });
    }
    if (d.venderPorTira) {
      if (!/^\d+$/.test(d.unidadesPorTira.trim()) || Number(d.unidadesPorTira) <= 1) {
        ctx.addIssue({ code: 'custom', path: ['unidadesPorTira'], message: 'Debe traer más de 1 unidad' });
      }
      if (!/^\d{1,8}(\.\d{1,2})?$/.test(d.precioTira.trim()) || Number(d.precioTira) <= 0) {
        ctx.addIssue({ code: 'custom', path: ['precioTira'], message: 'Ingresa el precio del empaque' });
      }
    }
  });

export type ProductoForm = z.infer<typeof productoFormSchema>;

export const CAMPOS_PRODUCTO = [
  'codigo',
  'descripcion',
  'nombreGenerico',
  'precioCompra',
  'precio',
  'stockMinimo',
  'empaque',
  'unidadesPorTira',
  'precioTira',
  'tipoId',
  'presentacionId',
  'laboratorioId',
] as const satisfies readonly (keyof ProductoForm)[];

export const productoVacio: ProductoForm = {
  codigo: '',
  descripcion: '',
  nombreGenerico: '',
  precioCompra: '',
  precio: '',
  stockMinimo: '10',
  venderPorTira: false,
  empaque: 'TIRA',
  unidadesPorTira: '12',
  precioTira: '',
  tipoId: '',
  presentacionId: '',
  laboratorioId: '',
};

export function productoAFormulario(p: Producto): ProductoForm {
  return {
    ...productoVacio,
    repuesto: p.repuesto,
    codigo: p.codigo,
    descripcion: p.descripcion,
    nombreGenerico: p.nombreGenerico ?? '',
    precioCompra: p.precioCompra,
    precio: p.precio,
    stockMinimo: String(p.stockMinimo),
    venderPorTira: p.unidadesPorTira > 1 && p.precioTira !== null,
    empaque: p.empaque,
    unidadesPorTira: p.unidadesPorTira > 1 ? String(p.unidadesPorTira) : '12',
    precioTira: p.precioTira ?? '',
    tipoId: String(p.tipo.id),
    presentacionId: String(p.presentacion.id),
    laboratorioId: String(p.laboratorio?.id ?? ''),
  };
}

export function formularioAPayload(f: ProductoForm): ProductoPayload {
  const porTira = f.venderPorTira && Number(f.unidadesPorTira) > 1;
  return {
    repuesto: f.repuesto,
    codigo: f.codigo.trim(),
    descripcion: f.descripcion.trim(),
    nombreGenerico: f.nombreGenerico.trim(),
    precio: f.precio.trim(),
    precioCompra: f.precioCompra.trim() || '0',
    stockMinimo: Number(f.stockMinimo),
    unidadesPorTira: porTira ? Number(f.unidadesPorTira) : 0,
    precioTira: porTira ? f.precioTira.trim() : null,
    empaque: f.empaque,
    tipoId: Number(f.tipoId),
    presentacionId: Number(f.presentacionId),
    laboratorioId: f.repuesto ? undefined : Number(f.laboratorioId),
  };
}

/** Ganancia de venta menos compra, en bolivianos. null si falta el precio de venta. */
export function gananciaDe(venta: string, compra: string): { monto: number; porcentaje: number | null } | null {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(venta.trim())) return null;
  const c = /^\d{1,8}(\.\d{1,2})?$/.test(compra.trim()) ? Number(compra) : 0;
  const monto = Number(venta) - c;
  return { monto, porcentaje: c > 0 ? (monto / c) * 100 : null };
}
