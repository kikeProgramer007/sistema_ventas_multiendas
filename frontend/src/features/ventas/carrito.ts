import { aCentavos, aMonto } from './dinero';
import type { ItemVentaPayload, MetodoPago, ProductoVenta, VentaPayload } from './types';

// Una línea es un producto por unidad o por tira (clave "P<id>U" / "P<id>T"), o un servicio ("S<n>").
// El stock del producto está en UNIDADES.

export interface LineaProducto {
  clave: string;
  tipo: 'producto';
  producto: ProductoVenta;
  porTira: boolean;
  cantidad: number;
  descuento: string;
}

export interface LineaServicio {
  clave: string;
  tipo: 'servicio';
  servicio: { id: number; nombre: string; icono?: string };
  precio: string;
  cantidad: number;
  descuento: string;
}

export type LineaCarrito = LineaProducto | LineaServicio;

export type AccionCarrito =
  | { tipo: 'agregarProducto'; producto: ProductoVenta; porTira?: boolean }
  | { tipo: 'agregarServicio'; servicio: { id: number; nombre: string; icono?: string }; precio: string }
  | { tipo: 'cantidad'; clave: string; cantidad: number }
  | { tipo: 'cambiarTira'; clave: string; porTira: boolean }
  | { tipo: 'descuento'; clave: string; descuento: string }
  | { tipo: 'precio'; clave: string; precio: string }
  | { tipo: 'quitar'; clave: string }
  | { tipo: 'actualizarProductos'; productos: ProductoVenta[] }
  | { tipo: 'vaciar' };

const MAX_SERVICIO = 100;
const claveProducto = (id: number, porTira: boolean) => `P${id}${porTira ? 'T' : 'U'}`;

export const vendePorTira = (p: ProductoVenta) => p.unidadesPorTira > 1 && p.precioTiraCentavos !== null;

/** Unidades de stock que descuenta cada "1" de la línea. */
export const factor = (l: LineaProducto) => (l.porTira ? l.producto.unidadesPorTira : 1);

function unidadesUsadas(lineas: LineaCarrito[], productoId: number, excepto?: string) {
  return lineas.reduce((s, l) => (l.tipo === 'producto' && l.producto.id === productoId && l.clave !== excepto ? s + l.cantidad * factor(l) : s), 0);
}

export function maximoLinea(l: LineaCarrito, lineas: LineaCarrito[]) {
  if (l.tipo === 'servicio') return MAX_SERVICIO;
  return Math.floor((l.producto.existencia - unidadesUsadas(lineas, l.producto.id, l.clave)) / factor(l));
}

function acotar(l: LineaCarrito, lineas: LineaCarrito[], cantidad: number): LineaCarrito {
  return { ...l, cantidad: Math.max(1, Math.min(Math.trunc(cantidad) || 1, Math.max(1, maximoLinea(l, lineas)))) };
}

export function carritoReducer(lineas: LineaCarrito[], accion: AccionCarrito): LineaCarrito[] {
  switch (accion.tipo) {
    case 'agregarProducto': {
      const porTira = Boolean(accion.porTira) && vendePorTira(accion.producto);
      const clave = claveProducto(accion.producto.id, porTira);
      const existente = lineas.find((l) => l.clave === clave);
      if (existente) return lineas.map((l) => (l === existente ? acotar(l, lineas, l.cantidad + 1) : l));
      const nueva: LineaProducto = { clave, tipo: 'producto', producto: accion.producto, porTira, cantidad: 1, descuento: '' };
      if (maximoLinea(nueva, lineas) < 1) return lineas;
      return [...lineas, nueva];
    }
    case 'agregarServicio': {
      const n = lineas.filter((l) => l.tipo === 'servicio').reduce((m, l) => Math.max(m, Number(l.clave.slice(1))), 0) + 1;
      return [...lineas, { clave: `S${n}`, tipo: 'servicio', servicio: accion.servicio, precio: accion.precio, cantidad: 1, descuento: '' }];
    }
    case 'cantidad':
      return lineas.map((l) => (l.clave === accion.clave ? acotar(l, lineas, accion.cantidad) : l));
    case 'cambiarTira': {
      const linea = lineas.find((l) => l.clave === accion.clave);
      if (!linea || linea.tipo !== 'producto') return lineas;
      const porTira = accion.porTira && vendePorTira(linea.producto);
      const clave = claveProducto(linea.producto.id, porTira);
      const resto = lineas.filter((l) => l !== linea);
      const cantidad = porTira !== linea.porTira
        ? porTira
          ? Math.max(1, Math.floor((linea.cantidad) / linea.producto.unidadesPorTira))
          : linea.cantidad * linea.producto.unidadesPorTira
        : linea.cantidad;
      const destino = resto.find((l) => l.clave === clave);
      if (destino) return resto.map((l) => (l === destino ? acotar(l, resto, l.cantidad + cantidad) : l));
      const nueva: LineaProducto = { ...linea, clave, porTira, cantidad };
      return lineas.map((l) => (l === linea ? acotar(nueva, resto, cantidad) : l));
    }
    case 'descuento':
      return lineas.map((l) => (l.clave === accion.clave ? { ...l, descuento: accion.descuento } : l));
    case 'precio':
      return lineas.map((l) => (l.clave === accion.clave && l.tipo === 'servicio' ? { ...l, precio: accion.precio } : l));
    case 'quitar':
      return lineas.filter((l) => l.clave !== accion.clave);
    case 'actualizarProductos': {
      const porId = new Map(accion.productos.map((p) => [p.id, p]));
      return lineas.map((l) => {
        if (l.tipo !== 'producto') return l;
        const fresco = porId.get(l.producto.id);
        if (!fresco) return l;
        const porTira = l.porTira && vendePorTira(fresco);
        return acotar({ ...l, producto: fresco, porTira }, lineas, l.cantidad);
      });
    }
    case 'vaciar':
      return [];
  }
}

export function alcanza(producto: ProductoVenta, lineas: LineaCarrito[], porTira = false): boolean {
  const necesita = porTira ? producto.unidadesPorTira : 1;
  return producto.existencia - unidadesUsadas(lineas, producto.id) >= necesita;
}

export function precioLinea(l: LineaProducto): number {
  return l.porTira ? (l.producto.precioTiraCentavos ?? 0) : l.producto.precioCentavos;
}

export interface CalculoLinea {
  precio: number;
  subtotal: number;
  descuento: number;
  total: number;
  error: string | null;
}

export function calcularLinea(l: LineaCarrito): CalculoLinea {
  const precio = l.tipo === 'producto' ? precioLinea(l) : aCentavos(l.precio);
  if (precio === null || precio <= 0) {
    return { precio: 0, subtotal: 0, descuento: 0, total: 0, error: precio === null ? 'Precio no válido' : 'Ingresa el precio' };
  }
  const subtotal = precio * l.cantidad;
  const descuento = aCentavos(l.descuento);
  if (descuento === null) return { precio, subtotal, descuento: 0, total: subtotal, error: 'Descuento no válido' };
  if (descuento > subtotal) return { precio, subtotal, descuento, total: subtotal, error: 'Mayor al importe' };
  return { precio, subtotal, descuento, total: subtotal - descuento, error: null };
}

export interface Totales {
  unidades: number;
  subtotal: number;
  descuentos: number;
  total: number;
  servicios: number;
  hayErrores: boolean;
}

export function calcularTotales(lineas: LineaCarrito[]): Totales {
  return lineas.reduce<Totales>(
    (t, l) => {
      const c = calcularLinea(l);
      return {
        unidades: t.unidades + (l.tipo === 'producto' ? l.cantidad * factor(l) : 0),
        subtotal: t.subtotal + c.subtotal,
        descuentos: t.descuentos + (c.error ? 0 : c.descuento),
        total: t.total + c.total,
        servicios: t.servicios + (l.tipo === 'servicio' ? c.total : 0),
        hayErrores: t.hayErrores || c.error !== null,
      };
    },
    { unidades: 0, subtotal: 0, descuentos: 0, total: 0, servicios: 0, hayErrores: false },
  );
}

export interface Pago {
  metodo: MetodoPago;
  qr: number;
  recibido: number | null;
}

export function aPayload(lineas: LineaCarrito[], clienteId: number, pago: Pago): VentaPayload {
  const items: ItemVentaPayload[] = lineas.map((l) => {
    const c = calcularLinea(l);
    return l.tipo === 'producto'
      ? { tipo: 'producto', productoId: l.producto.id, cantidad: l.cantidad, porTira: l.porTira, descuento: aMonto(c.descuento), precioEsperado: aMonto(precioLinea(l)) }
      : { tipo: 'servicio', servicioId: l.servicio.id, cantidad: l.cantidad, precio: aMonto(c.precio), descuento: aMonto(c.descuento) };
  });
  return {
    clienteId,
    items,
    pago: { metodo: pago.metodo, qr: aMonto(pago.metodo === 'mixto' ? pago.qr : 0) },
    importeRecibido: pago.recibido === null ? null : aMonto(pago.recibido),
  };
}

export function repartirPago(total: number, metodo: MetodoPago, montoQr: string): { efectivo: number; qr: number; error: string | null } {
  if (metodo === 'efectivo') return { efectivo: total, qr: 0, error: null };
  if (metodo === 'qr') return { efectivo: 0, qr: total, error: null };
  const qr = aCentavos(montoQr);
  if (qr === null) return { efectivo: total, qr: 0, error: 'Monto no válido' };
  if (qr <= 0 || qr >= total) return { efectivo: total - Math.min(qr, total), qr, error: 'Debe ser mayor a 0 y menor al total' };
  return { efectivo: total - qr, qr, error: null };
}
