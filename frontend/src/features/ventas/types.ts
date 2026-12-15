export interface ProductoVenta {
  id: number;
  codigo: string;
  descripcion: string;
  /** Nombre genérico / principio activo ('' si no se indicó). */
  nombreGenerico: string;
  presentacion: string;
  laboratorio: string;
  precio: string;
  precioCentavos: number;
  unidadesPorTira: number;
  precioTira: string | null;
  precioTiraCentavos: number | null;
  empaque: string;
  existencia: number;
  imagen: string | null;
  coincidenciaExacta: boolean;
  /** Código del producto encontrado del que este es equivalente (null = coincide con lo escrito). */
  equivalenteDe: string | null;
  /** Solo en tiendas de Repuestos. */
  repuesto?: ResumenRepuesto;
}

export interface ResumenRepuesto {
  parte: string;
  oem: string;
  marca: string;
  ubicacion: string;
  /** Códigos de referencia, cada uno por separado. */
  referencias?: string[];
  medidas?: string;
  articulo?: string;
  /** Vehículos compatibles; `coincide` = coincide con lo que se escribió en el buscador. */
  compatibles: { vehiculo: string; coincide: boolean }[];
}

export type MetodoPago = 'efectivo' | 'qr' | 'mixto';

export interface ClienteVenta {
  id: number;
  nombre: string;
  telefono: string;
}

export type ItemVentaPayload =
  | { tipo: 'producto'; productoId: number; cantidad: number; porTira: boolean; descuento: string; precioEsperado: string }
  | { tipo: 'servicio'; servicioId: number; cantidad: number; precio: string; descuento: string };

export interface VentaPayload {
  clienteId: number;
  items: ItemVentaPayload[];
  pago: { metodo: MetodoPago; qr: string };
  importeRecibido: string | null;
}

export interface VentaRegistrada {
  id: number;
  fecha: string;
  cliente: { id: number; nombre: string };
  usuario: { id: number; nombre: string };
  total: string;
  pago: { metodo: MetodoPago; efectivo: string; qr: string };
  importeRecibido: string | null;
  cambio: string | null;
  /** null si la venta está vigente. */
  anulacion: { fecha: string; motivo: string; usuario: { id: number; nombre: string } | null } | null;
  detalles: {
    id: number;
    tipo: 'producto' | 'servicio';
    descripcion: string;
    codigo: string;
    porTira: boolean;
    fraccion: boolean;
    cantidad: number;
    precio: string;
    descuento: string;
    total: string;
  }[];
}

export interface VentaResumen {
  id: number;
  fecha: string;
  cliente: string;
  usuario: string;
  productos: number;
  total: string;
  // Lo cobrado en efectivo y por QR (en una venta mixta suman el total)
  efectivo: string;
  qr: string;
  metodoPago: MetodoPago;
  anulada: boolean;
}

export type EstadoVenta = 'todas' | 'validas' | 'anuladas';
