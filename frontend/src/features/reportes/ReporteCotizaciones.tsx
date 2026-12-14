import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { Widget } from '@/shared/components/Widget';
import { Link } from 'react-router';
type Fila = { estado: string; cantidad: number; centavos: number };
const moneda = (n: number) => (n / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function useResumen(desde = '', hasta = '') {
  return useQuery({
    queryKey: ['resumen-cotizaciones', desde, hasta],
    queryFn: () => http<Fila[]>('/cotizaciones/resumen?desde=' + desde + '&hasta=' + hasta),
    retry: false,
  });
}
export function Pendientes() {
  const { data } = useResumen();
  if (!data) return null;
  const vigentes = data.filter((r) => ['PENDIENTE', 'APROBADA'].includes(r.estado));
  return (
    <Widget titulo="Cotizaciones vigentes" icono="file-text-o" acciones={<Link to="/cotizaciones">Ver historial</Link>}>
      <div className="row">
        {vigentes.map((r) => (
          <div key={r.estado} className="col-xs-6">
            <strong>{r.cantidad}</strong> {r.estado === 'PENDIENTE' ? 'pendientes' : 'aprobadas'} · Bs {moneda(r.centavos)}
          </div>
        ))}
      </div>
    </Widget>
  );
}
export function ReporteCotizaciones() {
  const [desde, inicio] = useState(''),
    [hasta, fin] = useState('');
  const { data, error, isLoading } = useResumen(desde, hasta);
  const emitidas = data?.reduce((n, r) => n + (!['BORRADOR', 'ANULADA'].includes(r.estado) ? r.cantidad : 0), 0) ?? 0;
  const convertidas = data?.find((r) => r.estado === 'CONVERTIDA')?.cantidad ?? 0;
  return (
    <Widget titulo="Cotizaciones por fecha de emisión" icono="file-text-o" cargando={isLoading}>
      <div className="row">
        <label className="col-sm-3">
          Desde
          <input className="form-control" type="date" value={desde} max={hasta} onChange={(e) => inicio(e.target.value)} />
        </label>
        <label className="col-sm-3">
          Hasta
          <input className="form-control" type="date" value={hasta} min={desde} onChange={(e) => fin(e.target.value)} />
        </label>
      </div>
      {error && <p className="red">{error.message}</p>}
      <table className="table table-bordered table-striped table-condensed">
        <thead>
          <tr>
            <th>Estado actual</th>
            <th className="text-right">Cantidad</th>
            <th className="text-right">Importe cotizado (Bs)</th>
          </tr>
        </thead>
        <tbody>
          {data?.map((r) => (
            <tr key={r.estado}>
              <td>{r.estado}</td>
              <td className="text-right">{r.cantidad}</td>
              <td className="text-right">{moneda(r.centavos)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Conversión a venta · {convertidas} de {emitidas} emitidas{' '}
        {emitidas > 0 && '(' + ((convertidas / emitidas) * 100).toFixed(1) + '%)'}. Se excluyen borradores y anuladas.
      </p>
    </Widget>
  );
}
