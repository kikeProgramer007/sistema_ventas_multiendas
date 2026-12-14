import { useState, type ReactNode } from 'react';
import { descargarCsv } from '@/shared/utils/csv';
import { BarraDato } from '@/shared/components/BarraDato';
import { GraficoColumnas } from '@/shared/components/GraficoColumnas';
import { Infobox } from '@/shared/components/Infobox';
import { Widget } from '@/shared/components/Widget';
import { useOrdenLocal } from '@/shared/hooks/useOrdenLocal';
import { ThOrdenable } from '@/shared/components/ThOrdenable';
import { useReporteVentas } from './hooks';
import { reportesApi } from './api';
import { ReportePdfModal } from './ReportePdfModal';
import { diaCorto, diaLargo, fechasDe, NOMBRES_PERIODO, type Periodo } from './periodos';
import { AlertaError } from '@/shared/components/AlertaError';
import { CampoRangoFechas } from '@/shared/components/CampoFecha';

export function ReporteVentas() {
  const [periodo, setPeriodo] = useState<Periodo>('7dias');
  const [rango, setRango] = useState(() => fechasDe('7dias'));
  const [verTabla, setVerTabla] = useState(false);
  const [verPdf, setVerPdf] = useState(false);
  const { desde, hasta } = periodo === 'rango' ? rango : fechasDe(periodo);
  const { data, isLoading, isFetching, error } = useReporteVentas(desde, hasta);
  // Orden por columna de cada tabla (en el navegador: los datos ya están completos).
  const puesto = new Map(data?.productos.map((p, i) => [p.id, i + 1]));
  const dias = useOrdenLocal(data?.porDia, { fecha: (d) => d.fecha, ventas: (d) => d.ventas, total: (d) => d.totalCentavos });
  const productos = useOrdenLocal(data?.productos, { puesto: (p) => puesto.get(p.id), producto: (p) => p.descripcion, unidades: (p) => p.unidades, total: (p) => p.totalCentavos });
  const vendedores = useOrdenLocal(data?.vendedores, { nombre: (v) => v.nombre, ventas: (v) => v.ventas, total: (v) => v.totalCentavos });
  const sufijo = `${desde}_a_${hasta}`;

  const filtros = (
    <div className="filtros-reporte">
      <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Período">
        {(Object.keys(NOMBRES_PERIODO) as Periodo[]).map((p) => (
          <button key={p} type="button" className={`btn ${periodo === p ? 'btn-primary' : 'btn-default'}`} aria-pressed={periodo === p}
            onClick={() => { if (p === 'rango') setRango({ desde, hasta }); setPeriodo(p); }}>
            {NOMBRES_PERIODO[p]}
          </button>
        ))}
      </div>
      {periodo === 'rango' && (
        <div className="filtro-rango">
          <CampoRangoFechas tamano="sm" desde={rango.desde} hasta={rango.hasta} onCambiar={setRango} />
        </div>
      )}
      <span className="periodo-texto">
        {desde === hasta ? diaLargo(desde) : `${diaLargo(desde)} — ${diaLargo(hasta)}`}
        {isFetching && <i className="fa fa-spinner fa-spin margin-left-5" aria-hidden="true" />}
      </span>
      <button type="button" className="btn btn-sm btn-primary" onClick={() => setVerPdf(true)}>
        <i className="ace-icon fa fa-file-pdf-o" aria-hidden="true" /> Reporte PDF
      </button>
    </div>
  );

  if (error) return <>{filtros}<AlertaError error={error} /></>;

  const r = data?.resumen;
  const maxProducto = Math.max(0, ...(data?.productos.map((p) => p.totalCentavos) ?? []));
  const maxVendedor = Math.max(0, ...(data?.vendedores.map((v) => v.totalCentavos) ?? []));

  return (
    <>
      {filtros}

      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="money" valor={r && `Bs ${r.total}`} titulo="Total vendido" ayuda="Total cobrado en el período." />
        <Infobox color="blue" icono="shopping-cart" valor={r?.ventas} titulo="Ventas" ayuda="Cantidad de ventas del período." />
        <Infobox color="blue" icono="ticket" valor={r && `Bs ${r.ticketPromedio}`} titulo="Ticket promedio" ayuda="Promedio por venta." />
        <Infobox color="brown" icono="cubes" valor={r?.unidades} titulo="Unidades vendidas" ayuda="Unidades de producto vendidas." />
        <Infobox color="orange" icono="tag" valor={r && `Bs ${r.descuentos}`} titulo="Descuentos" ayuda="Descuentos dados en el período." />
      </div>

      <Widget
        titulo="Ventas por día (Bs)"
        icono="bar-chart"
        sinRelleno
        acciones={
          <>
            <button type="button" className="btn-enlace" onClick={() => setVerTabla((v) => !v)}>
              <i className={`ace-icon fa fa-${verTabla ? 'bar-chart' : 'table'}`} aria-hidden="true" /> {verTabla ? 'Ver gráfico' : 'Ver tabla'}
            </button>
            <button type="button" className="btn-enlace" disabled={!data}
              onClick={() => data && descargarCsv(`ventas_por_dia_${sufijo}`, ['Fecha', 'Ventas', 'Total (Bs)'], data.porDia.map((d) => [diaLargo(d.fecha), d.ventas, d.total]))}>
              <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
            </button>
          </>
        }
      >
        {isLoading || !data ? (
          <p className="padding-8 text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Calculando…</p>
        ) : verTabla ? (
          <div className="tabla-scroll">
            <table className="table table-condensed dataTable">
              <thead>
                <tr>
                  <ThOrdenable campo="fecha" orden={dias.orden} onOrdenar={dias.ordenar}>Fecha</ThOrdenable>
                  <ThOrdenable campo="ventas" orden={dias.orden} onOrdenar={dias.ordenar} className="text-right">Ventas</ThOrdenable>
                  <ThOrdenable campo="total" orden={dias.orden} onOrdenar={dias.ordenar} className="text-right">Total (Bs)</ThOrdenable>
                </tr>
              </thead>
              <tbody>{dias.filas.map((d) => <tr key={d.fecha}><td>{diaLargo(d.fecha)}</td><td className="text-right">{d.ventas}</td><td className="text-right">{d.total}</td></tr>)}</tbody>
            </table>
          </div>
        ) : (
          <div className="padding-grafico">
            <GraficoColumnas
              descripcion={`Ventas por día del ${diaLargo(desde)} al ${diaLargo(hasta)}`}
              formatoEje={(v) => (v >= 10_000 * 100 ? `${Math.round(v / 100_000)}K` : String(Math.round(v / 100)))}
              datos={data.porDia.map((d) => ({
                clave: d.fecha,
                etiqueta: diaCorto(d.fecha),
                valor: d.totalCentavos,
                detalle: `${diaLargo(d.fecha)} · ${d.ventas} ${d.ventas === 1 ? 'venta' : 'ventas'} · Bs ${d.total}`,
              }))}
            />
          </div>
        )}
      </Widget>

      <div className="row">
        <div className="col-lg-7">
          <Widget
            titulo="Productos más vendidos"
            icono="trophy"
            sinRelleno
            acciones={
              <button type="button" className="btn-enlace" disabled={!data?.productos.length}
                onClick={() => data && descargarCsv(`productos_mas_vendidos_${sufijo}`, ['Código', 'Producto', 'Unidades', 'Total (Bs)'], data.productos.map((p) => [p.codigo, p.descripcion, p.unidades, p.total]))}>
                <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
              </button>
            }
          >
            <TablaVacia vacia={!!data && data.productos.length === 0}>
              <table className="table table-condensed dataTable">
                <thead>
                  <tr>
                    <ThOrdenable campo="puesto" orden={productos.orden} onOrdenar={productos.ordenar}>#</ThOrdenable>
                    <ThOrdenable campo="producto" orden={productos.orden} onOrdenar={productos.ordenar}>Producto</ThOrdenable>
                    <ThOrdenable campo="unidades" orden={productos.orden} onOrdenar={productos.ordenar} className="text-right">Unid.</ThOrdenable>
                    <ThOrdenable campo="total" orden={productos.orden} onOrdenar={productos.ordenar} className="col-barra">Total (Bs)</ThOrdenable>
                  </tr>
                </thead>
                <tbody>
                  {productos.filas.map((p) => (
                    <tr key={p.id}>
                      <td className="col-id">{puesto.get(p.id)}</td>
                      <td><strong className="producto-nombre">{p.descripcion}</strong><small className="producto-sub">{p.codigo}</small></td>
                      <td className="text-right">{p.unidades}</td>
                      <td className="col-barra"><BarraDato valor={p.totalCentavos} maximo={maxProducto} texto={p.total} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaVacia>
          </Widget>
        </div>
        <div className="col-lg-5">
          <Widget
            titulo="Ventas por vendedor"
            icono="user"
            sinRelleno
            acciones={
              <button type="button" className="btn-enlace" disabled={!data?.vendedores.length}
                onClick={() => data && descargarCsv(`ventas_por_vendedor_${sufijo}`, ['Vendedor', 'Ventas', 'Total (Bs)'], data.vendedores.map((v) => [v.nombre, v.ventas, v.total]))}>
                <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
              </button>
            }
          >
            <TablaVacia vacia={!!data && data.vendedores.length === 0}>
              <table className="table table-condensed dataTable">
                <thead>
                  <tr>
                    <ThOrdenable campo="nombre" orden={vendedores.orden} onOrdenar={vendedores.ordenar}>Vendedor</ThOrdenable>
                    <ThOrdenable campo="ventas" orden={vendedores.orden} onOrdenar={vendedores.ordenar} className="text-right">Ventas</ThOrdenable>
                    <ThOrdenable campo="total" orden={vendedores.orden} onOrdenar={vendedores.ordenar} className="col-barra">Total (Bs)</ThOrdenable>
                  </tr>
                </thead>
                <tbody>
                  {vendedores.filas.map((v) => (
                    <tr key={v.nombre}>
                      <td>{v.nombre}</td>
                      <td className="text-right">{v.ventas}</td>
                      <td className="col-barra"><BarraDato valor={v.totalCentavos} maximo={maxVendedor} texto={v.total} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaVacia>
          </Widget>
        </div>
      </div>
      {verPdf && (
        <ReportePdfModal
          titulo="Reporte de ventas"
          nombreArchivo={`reporte-ventas_${sufijo}.pdf`}
          cargar={() => reportesApi.ventasPdf(desde, hasta)}
          onCerrar={() => setVerPdf(false)}
        />
      )}
    </>
  );
}

function TablaVacia({ vacia, children }: { vacia: boolean; children: ReactNode }) {
  if (vacia) return <p className="padding-8 text-muted">Sin ventas en este período.</p>;
  return <div className="table-responsive">{children}</div>;
}
