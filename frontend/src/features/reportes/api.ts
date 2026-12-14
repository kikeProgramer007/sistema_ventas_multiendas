import { http, httpArchivo } from '@/shared/api/http';

export interface ReporteVentas {
  periodo: { desde: string; hasta: string };
  resumen: {
    ventas: number; total: string; ticketPromedio: string; unidades: number; descuentos: string; anuladas: number; totalAnulado: string;
    productos: string; servicios: string; efectivo: string; qr: string;
  };
  porDia: { fecha: string; ventas: number; total: string; totalCentavos: number }[];
  productos: { id: number; codigo: string; descripcion: string; unidades: number; total: string; totalCentavos: number }[];
  vendedores: { nombre: string; ventas: number; total: string; totalCentavos: number }[];
}

export interface ReporteInventario {
  resumen: { productos: number; unidades: number; valor: string; stockBajo: number; sinStock: number; porVencer: number; vencidos: number };
  porTipo: { tipo: string; productos: number; unidades: number; valor: string; valorCentavos: number }[];
}

export interface ReporteHoras {
  periodo: { desde: string; hasta: string; dias: number };
  totalVentas: number;
  pico: { hora: number; ventas: number; promedioVentas: number } | null;
  diaPico: { dia: number; ventas: number; promedio: number } | null;
  horas: { hora: number; ventas: number; total: string; totalCentavos: number; promedioVentas: number }[];
  porDia: { dia: number; ventas: number; promedio: number }[];
  /** [día de la semana: lunes = 0][hora 0-23] = cantidad de ventas */
  matriz: number[][];
}

export interface ReporteRotacion {
  periodo: { desde: string; hasta: string; dias: number };
  objetivo: number;
  productos: {
    id: number; codigo: string; descripcion: string; laboratorio: string; activo: boolean;
    unidades: number; ventas: number; total: string; porDia: number; stock: number; diasStock: number | null; sugerido: number;
  }[];
}

export interface FilaMensual {
  ventas: number; total: string; totalCentavos: number; productos: string; servicios: string;
  efectivo: string; qr: string; ticketPromedio: string; ganancia?: string;
}

export interface ReporteMensual {
  anio: number;
  conGanancia: boolean;
  meses: (FilaMensual & { mes: number })[];
  totales: FilaMensual;
}

export interface ReporteVencimientos {
  diasPorVencer: number;
  lotes: {
    loteId: number; codigo: string; descripcion: string; laboratorio: string; numero: string;
    vencimiento: string; diasRestantes: number; existencia: number; estado: 'vencido' | 'por_vencer';
  }[];
}

const q = (p: Record<string, string | number>) => new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)]));

export const reportesApi = {
  ventas: (desde: string, hasta: string) => http<ReporteVentas>('/reportes/ventas', { query: { desde, hasta } }),
  inventario: () => http<ReporteInventario>('/reportes/inventario'),
  ventasPdf: (desde: string, hasta: string) => httpArchivo(`/reportes/ventas/pdf?${new URLSearchParams({ desde, hasta })}`),
  inventarioPdf: () => httpArchivo('/reportes/inventario/pdf'),
  horas: (desde: string, hasta: string) => http<ReporteHoras>('/reportes/horas', { query: { desde, hasta } }),
  rotacion: (desde: string, hasta: string, objetivo: number) => http<ReporteRotacion>('/reportes/rotacion', { query: { desde, hasta, objetivo } }),
  rotacionExcel: (desde: string, hasta: string, objetivo: number) => httpArchivo(`/reportes/rotacion/excel?${q({ desde, hasta, objetivo })}`),
  mensual: (anio: number) => http<ReporteMensual>('/reportes/mensual', { query: { anio } }),
  mensualPdf: (anio: number) => httpArchivo(`/reportes/mensual/pdf?${q({ anio })}`),
  vencimientos: () => http<ReporteVencimientos>('/reportes/vencimientos'),
  vencimientosPdf: () => httpArchivo('/reportes/vencimientos/pdf'),
  vencimientosExcel: () => httpArchivo('/reportes/vencimientos/excel'),
};
