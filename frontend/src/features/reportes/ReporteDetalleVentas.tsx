import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { consulta, descargarArchivo, exportar, nombreConFecha } from '@/shared/utils/exportar';
import { notificar } from '@/shared/utils/notificar';
import { useOrdenLocal } from '@/shared/hooks/useOrdenLocal';
import { Widget } from '@/shared/components/Widget';
import { MultiSelect } from '@/shared/components/MultiSelect';
import { ThOrdenable } from '@/shared/components/ThOrdenable';
import { AlertaError } from '@/shared/components/AlertaError';
import { ventasApi } from '@/features/ventas/api';
import { formatearFecha } from '@/features/productos/fechas';
import { ReportePdfModal } from './ReportePdfModal';
import { SelectorPeriodo } from './SelectorPeriodo';
import { usePeriodo } from './usePeriodo';

type Metodo = 'efectivo' | 'qr' | 'mixto';

interface VentaDetalle {
  ticket: number;
  fecha: string;
  usuario: string;
  cliente: string;
  pago: Metodo;
  efectivo: string;
  qr: string;
  descuento: string;
  /** Vendido (ya con descuento) */
  vendido: string;
  /** Solo para el administrador */
  costo?: string;
  ganancia?: string;
}

interface ReporteDetalle {
  conGanancia: boolean;
  recortado: boolean;
  ventas: VentaDetalle[];
  totales: { ventas: number; efectivo: string; qr: string; descuento: string; vendido: string; costo?: string; ganancia?: string };
}

const NOMBRE_PAGO: Record<Metodo, string> = { efectivo: 'Efectivo', qr: 'QR', mixto: 'Mixto' };
const COLOR_PAGO: Record<Metodo, string> = { efectivo: 'label-success', qr: 'label-info', mixto: 'label-warning' };
const numero = (v: string | undefined) => (v ? Number(v.replace(/,/g, '')) : 0);

/** Reporte de ventas: una fila por venta (ticket), sin anuladas: efectivo, QR, descuento, vendido y (solo admin) costo y ganancia. */
export function ReporteDetalleVentas() {
  const periodo = usePeriodo('7dias');
  const [usuarioIds, setUsuarioIds] = useState<number[]>([]);
  const [metodos, setMetodos] = useState<Metodo[]>([]);
  const [verPdf, setVerPdf] = useState(false);
  const [bajando, setBajando] = useState(false);
  const parametros = { desde: periodo.desde, hasta: periodo.hasta, usuarioIds, metodos };
  const vendedores = useQuery({ queryKey: ['ventas', 'vendedores'], queryFn: ventasApi.vendedores, staleTime: 5 * 60_000 });
  const { data, isFetching, error } = useQuery({
    queryKey: ['ventas', 'detalle-ventas', parametros],
    queryFn: () => http<ReporteDetalle>(`/reportes/detalle-ventas${consulta(parametros)}`),
    placeholderData: keepPreviousData,
  });
  const tabla = useOrdenLocal(data?.ventas, {
    ticket: (v) => v.ticket, fecha: (v) => v.fecha, usuario: (v) => v.usuario, cliente: (v) => v.cliente, pago: (v) => v.pago,
    efectivo: (v) => numero(v.efectivo), qr: (v) => numero(v.qr), vendido: (v) => numero(v.vendido),
    descuento: (v) => numero(v.descuento), costo: (v) => numero(v.costo), ganancia: (v) => numero(v.ganancia),
  });
  const conGanancia = !!data?.conGanancia;
  const th = (campo: string, titulo: string, className?: string) => (
    <ThOrdenable campo={campo} orden={tabla.orden} onOrdenar={tabla.ordenar} className={className}>{titulo}</ThOrdenable>
  );
  const t = data?.totales;

  const excel = async () => {
    setBajando(true);
    try {
      descargarArchivo(await exportar('/reportes/detalle-ventas/exportar', 'excel', parametros), `${nombreConFecha('reporte-ventas')}.xlsx`);
    } catch (e) {
      notificar.error(e);
    } finally {
      setBajando(false);
    }
  };

  return (
    <>
      <SelectorPeriodo estado={periodo} cargando={isFetching}>
        <div className="filtro-vendedor-vendido">
          <MultiSelect id="detalle-usuario" valor={usuarioIds} onCambiar={setUsuarioIds} placeholder="Todos los usuarios"
            opciones={vendedores.data?.map((v) => ({ valor: v.id, texto: v.nombre }))} cargando={vendedores.isLoading} />
        </div>
        <div className="filtro-vendedor-vendido">
          <MultiSelect id="detalle-pago" valor={metodos} onCambiar={setMetodos} placeholder="Todas las formas de pago"
            opciones={(Object.keys(NOMBRE_PAGO) as Metodo[]).map((m) => ({ valor: m, texto: NOMBRE_PAGO[m] }))} />
        </div>
      </SelectorPeriodo>
      {error && <AlertaError error={error} />}

      <Widget titulo="Reporte de ventas" icono="list-ol" sinRelleno
        acciones={
          <>
            <button type="button" className="btn-enlace" disabled={!data?.ventas.length} onClick={() => setVerPdf(true)}>
              <i className="ace-icon fa fa-file-pdf-o" aria-hidden="true" /> PDF
            </button>
            <button type="button" className="btn-enlace" disabled={!data?.ventas.length || bajando} onClick={() => void excel()}>
              <i className={`ace-icon fa ${bajando ? 'fa-spinner fa-spin' : 'fa-file-excel-o'}`} aria-hidden="true" /> Excel
            </button>
          </>
        }>
        {data && data.ventas.length === 0 ? (
          <p className="padding-8 text-muted">No hay ventas con estos filtros en el período.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-striped table-bordered table-condensed dataTable">
              <thead>
                <tr>
                  <th className="text-center">#</th>
                  {th('ticket', 'Ticket', 'text-center')}
                  {th('fecha', 'Fecha', 'text-center')}
                  {th('usuario', 'Usuario')}
                  {th('cliente', 'Cliente')}
                  {th('pago', 'T. Pago', 'text-center')}
                  {th('efectivo', 'Efectivo', 'text-right')}
                  {th('qr', 'QR', 'text-right')}
                  {th('descuento', 'Descuento', 'text-right')}
                  {th('vendido', 'Vendido', 'text-right')}
                  {conGanancia && th('costo', 'Costo', 'text-right')}
                  {conGanancia && th('ganancia', 'Ganancia', 'text-right')}
                </tr>
              </thead>
              <tbody>
                {tabla.filas.map((v, i) => (
                  <tr key={v.ticket}>
                    <td className="text-center text-muted">{i + 1}</td>
                    <td className="text-center"><span className="codigo-barras">{String(v.ticket).padStart(6, '0')}</span></td>
                    <td className="text-center">{formatearFecha(new Date(v.fecha).toLocaleDateString('en-CA'))}</td>
                    <td>{v.usuario}</td>
                    <td>{v.cliente}</td>
                    <td className="text-center"><span className={`label label-sm ${COLOR_PAGO[v.pago]}`}>{NOMBRE_PAGO[v.pago]}</span></td>
                    <td className="text-right">{v.efectivo}</td>
                    <td className="text-right">{v.qr}</td>
                    <td className="text-right">{v.descuento}</td>
                    <td className="text-right"><strong>{v.vendido}</strong></td>
                    {conGanancia && <td className="text-right">{v.costo}</td>}
                    {conGanancia && <td className="text-right">{v.ganancia}</td>}
                  </tr>
                ))}
              </tbody>
              {t && (
                <tfoot>
                  <tr className="fila-total">
                    <td colSpan={6} className="text-right">Total ({t.ventas} ventas)</td>
                    <td className="text-right">{t.efectivo}</td>
                    <td className="text-right">{t.qr}</td>
                    <td className="text-right">{t.descuento}</td>
                    <td className="text-right">{t.vendido}</td>
                    {conGanancia && <td className="text-right">{t.costo}</td>}
                    {conGanancia && <td className="text-right">{t.ganancia}</td>}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
        {data?.recortado && <p className="padding-8 text-warning">Se muestran las primeras ventas: acorta el período para ver todo.</p>}
      </Widget>

      {verPdf && (
        <ReportePdfModal
          titulo="Reporte de ventas"
          nombreArchivo={`${nombreConFecha('reporte-ventas')}.pdf`}
          cargar={() => exportar('/reportes/detalle-ventas/exportar', 'pdf', parametros)}
          onCerrar={() => setVerPdf(false)}
        />
      )}
    </>
  );
}
