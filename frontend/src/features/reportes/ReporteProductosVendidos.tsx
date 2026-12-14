import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { consulta, descargarArchivo, exportar, nombreConFecha } from '@/shared/utils/exportar';
import { notificar } from '@/shared/utils/notificar';
import { useDebounce } from '@/shared/hooks/useDebounce';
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

type TipoVendido = 'todos' | 'productos' | 'servicios';

interface FilaVendida {
  fecha: string;
  vendedor: string;
  descripcion: string;
  tipo: 'producto' | 'servicio';
  cantidad: number;
  precioVenta: string;
  descuento: string;
  ventaNeta: string;
  /** Solo para el administrador (null en servicios) */
  costo?: string | null;
  ganancia?: string | null;
}

interface ReporteVendidos {
  conGanancia: boolean;
  recortado: boolean;
  filas: FilaVendida[];
  totales: { cantidad: number; precioVenta: string; descuento: string; ventaNeta: string; costo?: string; ganancia?: string };
}

const TIPOS: { id: TipoVendido; texto: string; icono: string }[] = [
  { id: 'todos', texto: 'Todos', icono: 'th-list' },
  { id: 'productos', texto: 'Productos', icono: 'medkit' },
  { id: 'servicios', texto: 'Servicios', icono: 'stethoscope' },
];

const numero = (v: string | null | undefined) => (v ? Number(v.replace(/,/g, '')) : 0);

/**
 * Productos (y servicios) vendidos en un período, por día y vendedor, con filtro de tipo, vendedor y producto.
 * Costo y ganancia solo los ve el administrador. PDF y Excel con el formato de los demás reportes.
 */
export function ReporteProductosVendidos() {
  const periodo = usePeriodo('7dias');
  const [tipo, setTipo] = useState<TipoVendido>('todos');
  const [usuarioIds, setUsuarioIds] = useState<number[]>([]);
  const [texto, setTexto] = useState('');
  const q = useDebounce(texto.trim(), 350);
  const [verPdf, setVerPdf] = useState(false);
  const [bajando, setBajando] = useState(false);
  const parametros = { desde: periodo.desde, hasta: periodo.hasta, tipo, usuarioIds, q };
  const vendedores = useQuery({ queryKey: ['ventas', 'vendedores'], queryFn: ventasApi.vendedores, staleTime: 5 * 60_000 });
  const { data, isFetching, error } = useQuery({
    queryKey: ['ventas', 'productos-vendidos', parametros],
    queryFn: () => http<ReporteVendidos>(`/reportes/productos-vendidos${consulta(parametros)}`),
    placeholderData: keepPreviousData,
  });
  const tabla = useOrdenLocal(data?.filas, {
    fecha: (f) => f.fecha, vendedor: (f) => f.vendedor, producto: (f) => f.descripcion, tipo: (f) => f.tipo, cantidad: (f) => f.cantidad,
    precio: (f) => numero(f.precioVenta), costo: (f) => numero(f.costo), descuento: (f) => numero(f.descuento), neta: (f) => numero(f.ventaNeta), ganancia: (f) => numero(f.ganancia),
  });
  const th = (campo: string, titulo: string, className?: string) => (
    <ThOrdenable campo={campo} orden={tabla.orden} onOrdenar={tabla.ordenar} className={className}>{titulo}</ThOrdenable>
  );
  const conGanancia = !!data?.conGanancia;
  const t = data?.totales;

  const excel = async () => {
    setBajando(true);
    try {
      descargarArchivo(await exportar('/reportes/productos-vendidos/exportar', 'excel', parametros), `${nombreConFecha('productos-vendidos')}.xlsx`);
    } catch (e) {
      notificar.error(e);
    } finally {
      setBajando(false);
    }
  };

  return (
    <>
      <SelectorPeriodo estado={periodo} cargando={isFetching}>
        <div className="btn-group btn-group-sm filtro-tipo-vendido" role="group" aria-label="Qué mostrar">
          {TIPOS.map((op) => (
            <button key={op.id} type="button" className={`btn ${tipo === op.id ? 'btn-primary' : 'btn-default'}`} aria-pressed={tipo === op.id} onClick={() => setTipo(op.id)}>
              <i className={`ace-icon fa fa-${op.icono}`} aria-hidden="true" /> {op.texto}
            </button>
          ))}
        </div>
        <div className="filtro-vendedor-vendido">
          <MultiSelect id="vendidos-vendedor" valor={usuarioIds} onCambiar={setUsuarioIds} placeholder="Todos los vendedores"
            opciones={vendedores.data?.map((v) => ({ valor: v.id, texto: v.nombre }))} cargando={vendedores.isLoading} />
        </div>
        <div className="input-group input-group-sm filtro-buscar-vendido">
          <span className="input-group-addon"><i className="ace-icon fa fa-search" aria-hidden="true" /></span>
          <input className="form-control" placeholder="Buscar producto o servicio…" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Buscar producto o servicio" />
        </div>
      </SelectorPeriodo>
      {error && <AlertaError error={error} />}

      <Widget titulo="Productos vendidos" icono="list-alt" sinRelleno
        acciones={
          <>
            <button type="button" className="btn-enlace" disabled={!data?.filas.length} onClick={() => setVerPdf(true)}>
              <i className="ace-icon fa fa-file-pdf-o" aria-hidden="true" /> PDF
            </button>
            <button type="button" className="btn-enlace" disabled={!data?.filas.length || bajando} onClick={() => void excel()}>
              <i className={`ace-icon fa ${bajando ? 'fa-spinner fa-spin' : 'fa-file-excel-o'}`} aria-hidden="true" /> Excel
            </button>
          </>
        }>
        {data && data.filas.length === 0 ? (
          <p className="padding-8 text-muted">No hay ventas con estos filtros en el período.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-striped table-bordered table-condensed dataTable tabla-vendidos">
              <thead>
                <tr>
                  <th className="text-center">#</th>
                  {th('fecha', 'Fecha')}
                  {th('vendedor', 'Vendedor')}
                  {th('producto', 'Producto / servicio')}
                  {th('tipo', 'Tipo', 'text-center')}
                  {th('cantidad', 'Cant.', 'text-right')}
                  {th('precio', 'P. venta', 'text-right')}
                  {conGanancia && th('costo', 'Costo', 'text-right')}
                  {th('descuento', 'Descuento', 'text-right')}
                  {th('neta', 'Venta neta', 'text-right')}
                  {conGanancia && th('ganancia', 'Ganancia', 'text-right')}
                </tr>
              </thead>
              <tbody>
                {tabla.filas.map((f, i) => (
                  <tr key={`${f.fecha}-${f.vendedor}-${f.tipo}-${f.descripcion}-${i}`}>
                    <td className="text-center text-muted">{i + 1}</td>
                    <td>{formatearFecha(f.fecha)}</td>
                    <td>{f.vendedor}</td>
                    <td>{f.descripcion}</td>
                    <td className="text-center">
                      <span className={`label label-sm ${f.tipo === 'producto' ? 'label-info' : 'label-purple'}`}>{f.tipo === 'producto' ? 'Producto' : 'Servicio'}</span>
                    </td>
                    <td className="text-right">{f.cantidad}</td>
                    <td className="text-right">{f.precioVenta}</td>
                    {conGanancia && <td className="text-right">{f.costo ?? <span className="text-muted">—</span>}</td>}
                    <td className="text-right">{f.descuento}</td>
                    <td className="text-right"><strong>{f.ventaNeta}</strong></td>
                    {conGanancia && <td className="text-right">{f.ganancia ?? <span className="text-muted">—</span>}</td>}
                  </tr>
                ))}
              </tbody>
              {t && (
                <tfoot>
                  <tr className="fila-total">
                    <td colSpan={5} className="text-right">Total</td>
                    <td className="text-right">{t.cantidad}</td>
                    <td className="text-right">{t.precioVenta}</td>
                    {conGanancia && <td className="text-right">{t.costo}</td>}
                    <td className="text-right">{t.descuento}</td>
                    <td className="text-right">{t.ventaNeta}</td>
                    {conGanancia && <td className="text-right">{t.ganancia}</td>}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
        {t && data && data.filas.length > 0 && (
          <div className="resumen-vendidos">
            <div><span>Vendiste</span><strong>Bs {t.ventaNeta}</strong></div>
            {conGanancia && <div><span>Te costó</span><strong>Bs {t.costo}</strong></div>}
            {conGanancia && <div className="ganancia"><span>Te quedó (ganancia, solo productos)</span><strong>Bs {t.ganancia}</strong></div>}
          </div>
        )}
        {data?.recortado && <p className="padding-8 text-warning">Se muestran las primeras filas: acorta el período para ver todo.</p>}
      </Widget>

      {verPdf && (
        <ReportePdfModal
          titulo="Productos vendidos"
          nombreArchivo={`${nombreConFecha('productos-vendidos')}.pdf`}
          cargar={() => exportar('/reportes/productos-vendidos/exportar', 'pdf', parametros)}
          onCerrar={() => setVerPdf(false)}
        />
      )}
    </>
  );
}
