import { useState } from 'react';
import { descargarArchivo } from '@/shared/utils/csv';
import { notificar } from '@/shared/utils/notificar';
import { Widget } from '@/shared/components/Widget';
import { formatearFecha, hoyISO } from '@/features/productos/fechas';
import { reportesApi } from './api';
import { useReporteVencimientos } from './hooks';
import { useOrdenLocal } from '@/shared/hooks/useOrdenLocal';
import { ThOrdenable } from '@/shared/components/ThOrdenable';
import { ReportePdfModal } from './ReportePdfModal';
import { AlertaError } from '@/shared/components/AlertaError';

// Lotes vencidos y por vencer (días de Configuración), en rojo; exportable a Excel y PDF.
export function ReporteVencimientos() {
  const { data, isLoading, error } = useReporteVencimientos();
  const [verPdf, setVerPdf] = useState(false);
  const [bajando, setBajando] = useState(false);
  const lotes = useOrdenLocal(data?.lotes, {
    producto: (l) => l.descripcion, lote: (l) => l.numero, vence: (l) => l.vencimiento, dias: (l) => l.diasRestantes,
    saldo: (l) => l.existencia, estado: (l) => (l.estado === 'vencido' ? 0 : 1),
  });
  const th = (campo: string, texto: string, className?: string) => (
    <ThOrdenable campo={campo} orden={lotes.orden} onOrdenar={lotes.ordenar} className={className}>{texto}</ThOrdenable>
  );

  const excel = async () => {
    setBajando(true);
    try {
      descargarArchivo(`vencimientos_${hoyISO()}.xlsx`, await reportesApi.vencimientosExcel());
    } catch (e) {
      notificar.error(e);
    } finally {
      setBajando(false);
    }
  };

  const vencidos = data?.lotes.filter((l) => l.estado === 'vencido').length ?? 0;

  return (
    <>
      <div className="filtros-reporte">
        <span className="periodo-texto">
          Lotes vencidos y los que vencen en los próximos <strong>{data?.diasPorVencer ?? '…'}</strong> días
        </span>
        <button type="button" className="btn btn-sm btn-success" disabled={bajando} onClick={() => void excel()}>
          <i className={`ace-icon fa ${bajando ? 'fa-spinner fa-spin' : 'fa-file-excel-o'}`} aria-hidden="true" /> Excel
        </button>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setVerPdf(true)}>
          <i className="ace-icon fa fa-file-pdf-o" aria-hidden="true" /> Imprimir
        </button>
      </div>
      {error && <AlertaError error={error} />}

      <Widget titulo={data ? `Vencimientos (${data.lotes.length} lotes · ${vencidos} vencidos)` : 'Vencimientos'} icono="clock-o" sinRelleno>
        {isLoading ? (
          <p className="padding-8 text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…</p>
        ) : !data?.lotes.length ? (
          <p className="padding-8 text-muted"><i className="ace-icon fa fa-check-circle green" aria-hidden="true" /> No hay lotes vencidos ni por vencer.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-condensed table-bordered tabla-vencimientos dataTable">
              <thead>
                <tr>
                  {th('producto', 'Producto')}{th('lote', 'Lote', 'hidden-xs')}{th('vence', 'Vence', 'text-center')}
                  {th('dias', 'Días', 'text-right')}{th('saldo', 'Saldo', 'text-right')}{th('estado', 'Estado')}
                </tr>
              </thead>
              <tbody>
                {lotes.filas.map((l) => (
                  <tr key={l.loteId} className={l.estado === 'vencido' ? 'fila-vencida' : 'fila-por-vencer'}>
                    <td><strong className="producto-nombre">{l.descripcion}</strong><small className="producto-sub">{l.codigo} · {l.laboratorio}</small></td>
                    <td className="hidden-xs">{l.numero || '—'}</td>
                    <td className="text-center">{formatearFecha(l.vencimiento)}</td>
                    <td className="text-right">{l.diasRestantes < 0 ? `hace ${-l.diasRestantes}` : l.diasRestantes}</td>
                    <td className="text-right"><strong>{l.existencia}</strong></td>
                    <td>{l.estado === 'vencido' ? <span className="label label-danger">VENCIDO</span> : <span className="label label-warning">Por vencer</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Widget>

      {verPdf && <ReportePdfModal titulo="Medicamentos vencidos y por vencer" nombreArchivo={`vencimientos_${hoyISO()}.pdf`} cargar={reportesApi.vencimientosPdf} onCerrar={() => setVerPdf(false)} />}
    </>
  );
}
