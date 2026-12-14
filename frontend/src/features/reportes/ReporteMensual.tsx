import { useState } from 'react';
import { descargarCsv } from '@/shared/utils/csv';
import { GraficoColumnas } from '@/shared/components/GraficoColumnas';
import { Infobox } from '@/shared/components/Infobox';
import { Widget } from '@/shared/components/Widget';
import { useOrdenLocal } from '@/shared/hooks/useOrdenLocal';
import { ThOrdenable } from '@/shared/components/ThOrdenable';
import { reportesApi } from './api';
import { useReporteMensual } from './hooks';
import { ReportePdfModal } from './ReportePdfModal';
import { AlertaError } from '@/shared/components/AlertaError';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// Ventas mes a mes de un año, imprimible.
export function ReporteMensual() {
  const [anioActual] = useState(() => new Date().getFullYear());
  const [anio, setAnio] = useState(anioActual);
  const [verPdf, setVerPdf] = useState(false);
  const { data, isFetching, error } = useReporteMensual(anio);
  const t = data?.totales;
  const numero = (s: string | undefined) => (s ? Number(s.replace(/,/g, '')) : null);
  const meses = useOrdenLocal(data?.meses, {
    mes: (m) => m.mes, ventas: (m) => m.ventas, productos: (m) => numero(m.productos), servicios: (m) => numero(m.servicios),
    efectivo: (m) => numero(m.efectivo), qr: (m) => numero(m.qr), ganancia: (m) => numero(m.ganancia), total: (m) => m.totalCentavos,
  });
  const th = (campo: string, texto: string, className?: string) => (
    <ThOrdenable campo={campo} orden={meses.orden} onOrdenar={meses.ordenar} className={className}>{texto}</ThOrdenable>
  );

  return (
    <>
      <div className="filtros-reporte">
        <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Año">
          {[anioActual - 2, anioActual - 1, anioActual].map((a) => (
            <button key={a} type="button" className={`btn ${anio === a ? 'btn-primary' : 'btn-default'}`} aria-pressed={anio === a} onClick={() => setAnio(a)}>{a}</button>
          ))}
        </div>
        <span className="periodo-texto">
          Enero a diciembre de {anio}{isFetching && <i className="fa fa-spinner fa-spin margin-left-5" aria-hidden="true" />}
        </span>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setVerPdf(true)}>
          <i className="ace-icon fa fa-file-pdf-o" aria-hidden="true" /> Imprimir
        </button>
      </div>
      {error && <AlertaError error={error} />}

      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="money" valor={t && `Bs ${t.total}`} titulo={`Vendido en ${anio}`} ayuda={`Total vendido en ${anio}.`} />
        <Infobox color="blue" icono="shopping-cart" valor={t?.ventas} titulo="Ventas" ayuda="Cantidad de ventas del año." />
        <Infobox color="blue" icono="ticket" valor={t && `Bs ${t.ticketPromedio}`} titulo="Ticket promedio" ayuda="Promedio por venta." />
        {data?.conGanancia && <Infobox color="blue2" icono="line-chart" valor={t && `Bs ${t.ganancia}`} titulo="Ganancia" ayuda="Ganancia solo de productos (sin servicios)." />}
        <Infobox color="pink" icono="stethoscope" valor={t && `Bs ${t.servicios}`} titulo="Servicios" ayuda="Cobrado por servicios en el año." />
      </div>

      <Widget titulo="Ventas por mes (Bs)" icono="bar-chart" sinRelleno>
        <div className="padding-grafico">
          {data && (
            <GraficoColumnas
              descripcion={`Ventas por mes de ${anio}`}
              formatoEje={(v) => (v >= 10_000 * 100 ? `${Math.round(v / 100_000)}K` : String(Math.round(v / 100)))}
              datos={data.meses.map((m) => ({ clave: String(m.mes), etiqueta: MESES[m.mes - 1].slice(0, 3), valor: m.totalCentavos, detalle: `${MESES[m.mes - 1]} · ${m.ventas} ventas · Bs ${m.total}` }))}
            />
          )}
        </div>
      </Widget>

      <Widget titulo="Detalle por mes" icono="table" sinRelleno
        acciones={
          <button type="button" className="btn-enlace" disabled={!data}
            onClick={() => data && descargarCsv(`ventas_por_mes_${anio}`,
              ['Mes', 'Ventas', 'Productos', 'Servicios', 'Efectivo', 'QR', ...(data.conGanancia ? ['Ganancia'] : []), 'Total'],
              data.meses.map((m) => [MESES[m.mes - 1], m.ventas, m.productos, m.servicios, m.efectivo, m.qr, ...(data.conGanancia ? [m.ganancia ?? ''] : []), m.total]))}>
            <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
          </button>
        }>
        <div className="table-responsive">
          <table className="table table-condensed table-striped dataTable">
            <thead>
              <tr>
                {th('mes', 'Mes')}{th('ventas', 'Ventas', 'text-right')}{th('productos', 'Productos', 'text-right hidden-xs')}{th('servicios', 'Servicios', 'text-right hidden-xs')}
                {th('efectivo', 'Efectivo', 'text-right hidden-xs')}{th('qr', 'QR', 'text-right hidden-xs')}
                {data?.conGanancia && th('ganancia', 'Ganancia', 'text-right')}{th('total', 'Total', 'text-right')}
              </tr>
            </thead>
            <tbody>
              {data && meses.filas.map((m) => (
                <tr key={m.mes} className={m.ventas ? undefined : 'text-muted'}>
                  <td>{MESES[m.mes - 1]}</td><td className="text-right">{m.ventas}</td>
                  <td className="text-right hidden-xs">{m.productos}</td><td className="text-right hidden-xs">{m.servicios}</td>
                  <td className="text-right hidden-xs">{m.efectivo}</td><td className="text-right hidden-xs">{m.qr}</td>
                  {data.conGanancia && <td className="text-right">{m.ganancia}</td>}<td className="text-right"><strong>{m.total}</strong></td>
                </tr>
              ))}
            </tbody>
            {t && (
              <tfoot>
                <tr className="fila-total">
                  <td>Total</td><td className="text-right">{t.ventas}</td><td className="text-right hidden-xs">{t.productos}</td><td className="text-right hidden-xs">{t.servicios}</td>
                  <td className="text-right hidden-xs">{t.efectivo}</td><td className="text-right hidden-xs">{t.qr}</td>
                  {data?.conGanancia && <td className="text-right">{t.ganancia}</td>}<td className="text-right">{t.total}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Widget>

      {verPdf && <ReportePdfModal titulo={`Ventas por mes ${anio}`} nombreArchivo={`ventas-por-mes_${anio}.pdf`} cargar={() => reportesApi.mensualPdf(anio)} onCerrar={() => setVerPdf(false)} />}
    </>
  );
}
