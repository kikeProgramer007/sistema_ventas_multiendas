import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { http, httpArchivo } from '@/shared/api/http';

export interface Arqueo {
  fecha: string;
  usuarioId: number | null;
  /** Caja del arqueo; null = todo el día (solo el administrador) */
  caja: { id: number; ultimoTicket: number | null; usuario: { id: number; nombre: string }; abiertaEn: string | null; cerradaEn: string | null } | null;
  ventas: number;
  unidades: number;
  total: string;
  productos: string;
  servicios: string;
  descuentos: string;
  efectivo: string;
  qr: string;
  costo: string;
  gananciaProductos: string;
  ganancia: string;
  margen: number;
  lineasSinCosto: number;
  anuladas: { cantidad: number; total: string };
  compras: { cantidad: number; total: string };
  /** Compras pagadas con efectivo de las cajas del día (salieron del cajón). */
  comprasCaja: { cantidad: number; total: string; qr: string };
  /** Lo que debería haber en la cuenta QR (referencia) */
  qrEnCuenta: string;
  /** Gastos del día: los de efectivo salieron de la caja. */
  gastos: { cantidad: number; total: string; efectivo: string; otros: string; porCategoria: { nombre: string; cantidad: number; total: string }[] };
  /** Efectivo cobrado − gastos en efectivo */
  efectivoNeto: string;
  /** Ganancia − gastos */
  gananciaNeta: string;
  /** Otros ingresos del día (los de efectivo entraron a la caja) */
  otrosIngresos: { cantidad: number; total: string; efectivo: string };
  /** Efectivo que debe haber en el cajón: fondo + cobrado en efectivo + otros ingresos en efectivo − gastos en efectivo */
  efectivoEnCaja: string;
  /** Ingresos y egresos que afectan el arqueo (árbol) */
  resumen: {
    ingresos: {
      total: string;
      fondo: { total: string; efectivo: string; qr: string; cajas: number };
      ventas: { total: string; efectivo: string; qr: string; productos: string; servicios: string };
      otros: { total: string; efectivo: string; qr: string };
      descuentos: string;
    };
    egresos: { total: string; gastos: { total: string; efectivo: string; qr: string }; compras: { cantidad: number; total: string; efectivo: string; qr: string } };
    saldo: { total: string; efectivo: string; cuentas: string };
  };
  porServicio: { nombre: string; cantidad: number; total: string }[];
  porVendedor: { id: number; nombre: string; ventas: number; total: string; efectivo: string; qr: string }[];
}

/** Qué se arquea: una caja (por id), todo el día (solo admin) o null = lo que decide el servidor (mi caja). */
export type CajaArqueo = number | 'dia' | null;

const parametros = (fecha: string, usuarioId: number | null, caja: CajaArqueo, contado?: string) =>
  new URLSearchParams({
    fecha,
    ...(usuarioId && typeof caja !== 'number' ? { usuarioId: String(usuarioId) } : {}),
    ...(typeof caja === 'number' ? { turnoId: String(caja) } : {}),
    ...(contado ? { contado } : {}),
  });

/** Lista detrás de cada monto del arqueo (solo consulta). */
export type TipoDetalleArqueo = 'ventas' | 'anuladas' | 'productos' | 'servicios' | 'gastos' | 'ingresos' | 'compras';
export interface DetalleArqueo {
  titulo: string;
  columnas: { titulo: string; derecha?: boolean }[];
  filas: string[][];
  total: string;
}

export const cajaApi = {
  detalle: (fecha: string, usuarioId: number | null, caja: CajaArqueo, tipo: TipoDetalleArqueo) =>
    http<DetalleArqueo>(`/caja/arqueo/detalle?${parametros(fecha, usuarioId, caja)}&tipo=${tipo}`),
  arqueo: (fecha: string, usuarioId: number | null, caja: CajaArqueo) => http<Arqueo>(`/caja/arqueo?${parametros(fecha, usuarioId, caja)}`),
  arqueoPdf: (fecha: string, usuarioId: number | null, caja: CajaArqueo, contado?: string) =>
    httpArchivo(`/caja/arqueo/pdf?${parametros(fecha, usuarioId, caja, contado)}`),
};

// Clave bajo ['ventas', ...]: se refresca sola cuando otra caja vende o anula (tiempo real).
export function useArqueo(fecha: string, usuarioId: number | null, caja: CajaArqueo) {
  return useQuery({
    queryKey: ['ventas', 'arqueo', fecha, usuarioId, caja],
    queryFn: () => cajaApi.arqueo(fecha, usuarioId, caja),
    placeholderData: keepPreviousData,
  });
}
