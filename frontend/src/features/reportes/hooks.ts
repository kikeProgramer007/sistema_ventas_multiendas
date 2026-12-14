import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { reportesApi } from './api';

// Los reportes viven bajo la clave "ventas"/"productos": cuando el tiempo real avisa
// de una venta o un cambio de stock, se recalculan solos.
export function useReporteVentas(desde: string, hasta: string) {
  return useQuery({
    queryKey: ['ventas', 'reporte', desde, hasta],
    queryFn: () => reportesApi.ventas(desde, hasta),
    placeholderData: keepPreviousData,
  });
}

export function useReporteInventario() {
  return useQuery({ queryKey: ['productos', 'reporte-inventario'], queryFn: reportesApi.inventario });
}

export function useReporteHoras(desde: string, hasta: string) {
  return useQuery({ queryKey: ['ventas', 'horas', desde, hasta], queryFn: () => reportesApi.horas(desde, hasta), placeholderData: keepPreviousData });
}

export function useReporteRotacion(desde: string, hasta: string, objetivo: number) {
  return useQuery({
    queryKey: ['ventas', 'rotacion', desde, hasta, objetivo],
    queryFn: () => reportesApi.rotacion(desde, hasta, objetivo),
    placeholderData: keepPreviousData,
  });
}

export function useReporteMensual(anio: number) {
  return useQuery({ queryKey: ['ventas', 'mensual', anio], queryFn: () => reportesApi.mensual(anio), placeholderData: keepPreviousData });
}

export function useReporteVencimientos() {
  return useQuery({ queryKey: ['productos', 'vencimientos'], queryFn: reportesApi.vencimientos });
}
