import { useState } from 'react';
import { iconoProducto } from '@/features/tienda/perfil';
import { descargarCsv } from '@/shared/utils/csv';
import { BarraDato } from '@/shared/components/BarraDato';
import { Infobox } from '@/shared/components/Infobox';
import { Widget } from '@/shared/components/Widget';
import { useReporteInventario } from './hooks';
import { useOrdenLocal } from '@/shared/hooks/useOrdenLocal';
import { ThOrdenable } from '@/shared/components/ThOrdenable';
import { reportesApi } from './api';
import { hoyISO } from '@/features/productos/fechas';
import { ReportePdfModal } from './ReportePdfModal';
import { AlertaError } from '@/shared/components/AlertaError';

// Foto actual del inventario: valor a precio de venta, alertas y desglose por tipo.
export function ReporteInventario() {
  const { data, isLoading, error } = useReporteInventario();
  const [verPdf, setVerPdf] = useState(false);
  const tipos = useOrdenLocal(data?.porTipo, { tipo: (t) => t.tipo, productos: (t) => t.productos, unidades: (t) => t.unidades, valor: (t) => t.valorCentavos });
  if (error) return <AlertaError error={error} />;
  const r = data?.resumen;
  const maximo = Math.max(0, ...(data?.porTipo.map((t) => t.valorCentavos) ?? []));

  return (
    <>
      <div className="filtros-reporte">
        <span className="periodo-texto">Situación actual del inventario</span>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setVerPdf(true)}>
          <i className="ace-icon fa fa-file-pdf-o" aria-hidden="true" /> Reporte PDF
        </button>
      </div>
      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="money" valor={r && `Bs ${r.valor}`} titulo="Valor del inventario" ayuda="Valor del stock al costo." />
        <Infobox color="blue" icono={iconoProducto()} valor={r?.productos} titulo="Productos activos" ayuda="Productos en el catálogo." />
        <Infobox color="blue" icono="cubes" valor={r?.unidades} titulo="Unidades en stock" ayuda="Unidades en existencia." />
        <Infobox color="orange" icono="exclamation-triangle" valor={r?.stockBajo} titulo={r?.sinStock ? `Stock bajo · ${r.sinStock} sin stock` : 'Stock bajo'} ayuda="En o bajo el mínimo." />
      </div>

      <Widget
        titulo="Inventario por tipo de producto"
        icono="tags"
        sinRelleno
        acciones={
          <button type="button" className="btn-enlace" disabled={!data}
            onClick={() => data && descargarCsv(`inventario_por_tipo_${new Date().toLocaleDateString('en-CA')}`, ['Tipo', 'Productos', 'Unidades', 'Valor (Bs)'], data.porTipo.map((t) => [t.tipo, t.productos, t.unidades, t.valor]))}>
            <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
          </button>
        }
      >
        {isLoading ? (
          <p className="padding-8 text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Calculando…</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-condensed dataTable">
              <thead>
                <tr>
                  <ThOrdenable campo="tipo" orden={tipos.orden} onOrdenar={tipos.ordenar}>Tipo</ThOrdenable>
                  <ThOrdenable campo="productos" orden={tipos.orden} onOrdenar={tipos.ordenar} className="text-right">Productos</ThOrdenable>
                  <ThOrdenable campo="unidades" orden={tipos.orden} onOrdenar={tipos.ordenar} className="text-right">Unidades</ThOrdenable>
                  <ThOrdenable campo="valor" orden={tipos.orden} onOrdenar={tipos.ordenar} className="col-barra">Valor (Bs)</ThOrdenable>
                </tr>
              </thead>
              <tbody>
                {tipos.filas.map((t) => (
                  <tr key={t.tipo}>
                    <td>{t.tipo}</td>
                    <td className="text-right">{t.productos}</td>
                    <td className="text-right">{t.unidades}</td>
                    <td className="col-barra"><BarraDato valor={t.valorCentavos} maximo={maximo} texto={t.valor} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Widget>
      <p className="nota-reporte text-muted">
        <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> El valor se calcula con el precio de venta actual × unidades en stock.
      </p>
      {verPdf && (
        <ReportePdfModal
          titulo="Reporte de inventario"
          nombreArchivo={`reporte-inventario_${hoyISO()}.pdf`}
          cargar={reportesApi.inventarioPdf}
          onCerrar={() => setVerPdf(false)}
        />
      )}
    </>
  );
}
