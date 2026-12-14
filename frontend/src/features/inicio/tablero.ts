import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export interface TableroVentas {
  tipo: 'caja' | 'periodo' | 'hoy';
  cajas: { id: number; usuario: string; abiertaEn: string; fondo: string }[];
  aviso?: string;
  desde: string;
  hasta: string;
  agrupado: 'hora' | 'dia';
  resumen: { total: string; ventas: number; ticketPromedio: string; anuladas: number; cobradoEfectivo: string; cobradoQr: string };
  serie: { clave: string; total: string; ventas: number }[];
  // Lo cobrado por forma de pago: una venta mixta reparte su monto entre efectivo y QR.
  porPago: { metodo: 'efectivo' | 'qr'; total: string; ventas: number; mixtas: number }[];
  tendencia: { dia: string; total: string; ventas: number }[];
}

export type AlcanceTablero = { alcance: 'caja' } | { alcance: 'periodo'; desde: string; hasta: string };

/** Flujo de ventas del inicio. Clave bajo "ventas": se actualiza solo al vender o anular en cualquier caja. */
export function useTableroVentas(alcance: AlcanceTablero, habilitado: boolean) {
  return useQuery({
    queryKey: ['ventas', 'tablero', alcance],
    queryFn: ({ signal }) => http<TableroVentas>('/tablero/ventas', { query: { ...alcance }, signal }),
    placeholderData: keepPreviousData,
    enabled: habilitado,
    refetchInterval: 60_000,
  });
}
