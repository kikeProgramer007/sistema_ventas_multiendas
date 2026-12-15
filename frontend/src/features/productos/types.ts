import type { ParametrosListado } from '@/shared/api/types';
import type { Empaque } from './empaques';

export interface Producto {
  id: number;
  codigo: string;
  descripcion: string;
  /** Nombre genérico / principio activo ('' si no se indicó). */
  repuesto?:{marca:string;parte:string;oem:string;ubicacion:string;procedencia:string;medidas:string;articulo:string;referencias:string;aplicaciones:string};
  nombreGenerico: string;
  imagen: string | null;
  /** Precio de venta de una unidad. */
  precio: string;
  precioCentavos: number;
  /** Precio de compra de una unidad. */
  precioCompra: string;
  precioCompraCentavos: number;
  existencia: number;
  stockMinimo: number;
  /** 0 = solo se vende por unidad. */
  unidadesPorTira: number;
  /** Precio del empaque; null = no se vende por empaque. */
  precioTira: string | null;
  precioTiraCentavos: number | null;
  empaque: Empaque;
  tipo: { id: number; nombre: string };
  presentacion: { id: number; nombre: string; nombreCorto: string };
  laboratorio: { id: number; nombre: string } | null;
  /** Vencimiento más próximo entre los lotes con stock; null = ninguno controla vencimiento. */
  vence: { fecha: string; estado: EstadoVencimiento } | null;
  /** Cuántos lotes tienen stock. */
  lotesConStock: number;
}

/** vencido | por_vencer (dentro de los días de Configuración) | ok */
export type EstadoVencimiento = 'vencido' | 'por_vencer' | 'ok';

/** Lote con stock, para la ficha del producto. */
export interface LoteProducto {
  id: number;
  numero: string;
  vencimiento: string | null;
  fabricado: string | null;
  comprado: string | null;
  estado: EstadoVencimiento;
  cantidadInicial: number;
  existencia: number;
  costo: string;
  compra: { id: number; documento: string; proveedor: string } | null;
}

export interface LotesProducto {
  diasPorVencer: number;
  lotes: LoteProducto[];
}

export type AlertaProducto = 'agotados' | 'stock_bajo';

export interface ResumenProductos {
  total: number;
  agotados: number;
  stockBajo: number;
}

export interface ParametrosProductos extends ParametrosListado {
  alerta?: AlertaProducto;
  stock?: 'agotados' | 'stock_bajo' | 'con_stock';
  tipoIds?: string;
  presentacionIds?: string;
  laboratorioIds?: string;
}

export interface ProductoPayload {
  codigo: string;
  descripcion: string;
  repuesto?:{marca:string;parte:string;oem:string;ubicacion:string;procedencia:string;medidas:string;articulo:string;referencias:string;aplicaciones:string};
  nombreGenerico: string;
  precio: string;
  precioCompra: string;
  stockMinimo: number;
  unidadesPorTira: number;
  precioTira: string | null;
  empaque: Empaque;
  tipoId: number;
  presentacionId: number;
  laboratorioId?: number;
}

/** Lote que cambia con una corrección de stock (vista previa antes de guardar). */
export interface LoteAjustado {
  id: number;
  numero: string;
  vencimiento: string | null;
  vencido: boolean;
  antes: number;
  despues: number;
}

export interface VistaAjuste {
  existenciaFinal: number;
  /** Por qué no se puede guardar (ej: restar más de lo que hay); null si se puede. */
  error: string | null;
  lotes: LoteAjustado[];
}
