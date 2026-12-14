import { useState } from 'react';
import { descargarArchivo } from '@/shared/utils/csv';
import { notificar } from '@/shared/utils/notificar';
import { Widget } from '@/shared/components/Widget';
import { reportesApi } from './api';
import { useReporteRotacion } from './hooks';
import { SelectorPeriodo } from './SelectorPeriodo';
import { usePeriodo } from './usePeriodo';
import { useOrdenLocal } from '@/shared/hooks/useOrdenLocal';
import { ThOrdenable } from '@/shared/components/ThOrdenable';
import { AlertaError } from '@/shared/components/AlertaError';

const OBJETIVOS = [15, 30, 60];

// Mayor rotación: qué se vende más, cuántos días alcanza el stock y cuánto conviene comprar.
export function ReporteRotacion() {
  const periodo = usePeriodo('30dias');
  const [objetivo, setObjetivo] = useState(30);
  const [bajando, setBajando] = useState(false);
  const { data, isFetching, error } = useReporteRotacion(periodo.desde, periodo.hasta, objetivo);
  const puesto = new Map(data?.productos.map((p, i) => [p.id, i + 1]));
  const tabla = useOrdenLocal(data?.productos, {
    puesto: (p) => puesto.get(p.id), producto: (p) => p.descripcion, vendidas: (p) => p.unidades, porDia: (p) => p.porDia,
    stock: (p) => p.stock, diasStock: (p) => p.diasStock, comprar: (p) => p.sugerido, vendido: (p) => Number(p.total.replace(/,/g, '')),
  });
  const th = (campo: string, texto: string, className?: string) => (
    <ThOrdenable campo={campo} orden={tabla.orden} onOrdenar={tabla.ordenar} className={className}>{texto}</ThOrdenable>
  );

  const excel = async () => {
    setBajando(true);
    try {
      descargarArchivo(`rotacion_${periodo.desde}_a_${periodo.hasta}.xlsx`, await reportesApi.rotacionExcel(periodo.desde, periodo.hasta, objetivo));
    } catch (e) {
      notificar.error(e);
    } finally {
      setBajando(false);
    }
  };

  return (
    <>
      <SelectorPeriodo estado={periodo} cargando={isFetching}>
        <label className="objetivo-compra">
          Comprar para
          <select className="form-control input-sm" value={objetivo} onChange={(e) => setObjetivo(Number(e.target.value))}>
            {OBJETIVOS.map((o) => <option key={o} value={o}>{o} días</option>)}
          </select>
        </label>
      </SelectorPeriodo>
      {error && <AlertaError error={error} />}

      <Widget titulo="Productos de mayor rotación" icono="refresh" sinRelleno
        acciones={
          <button type="button" className="btn-enlace" disabled={!data?.productos.length || bajando} onClick={() => void excel()}>
            <i className={`ace-icon fa ${bajando ? 'fa-spinner fa-spin' : 'fa-file-excel-o'}`} aria-hidden="true" /> Excel
          </button>
        }>
        {data && data.productos.length === 0 ? (
          <p className="padding-8 text-muted">No hubo ventas de productos en este período.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-condensed table-striped tabla-rotacion dataTable">
              <thead>
                <tr>
                  {th('puesto', '#', 'col-id')}
                  {th('producto', 'Producto')}
                  {th('vendidas', 'Vendidas', 'text-right')}
                  {th('porDia', 'Por día', 'text-right hidden-xs')}
                  {th('stock', 'Stock', 'text-right')}
                  {th('diasStock', 'Días de stock', 'text-center')}
                  {th('comprar', 'Comprar', 'text-right')}
                  {th('vendido', 'Vendido (Bs)', 'text-right hidden-xs')}
                </tr>
              </thead>
              <tbody>
                {tabla.filas.map((p) => (
                  <tr key={p.id}>
                    <td className="col-id">{puesto.get(p.id)}</td>
                    <td><strong className="producto-nombre">{p.descripcion}</strong><small className="producto-sub">{p.codigo} · {p.laboratorio}</small></td>
                    <td className="text-right"><strong>{p.unidades}</strong></td>
                    <td className="text-right hidden-xs">{p.porDia}</td>
                    <td className="text-right">{p.stock}</td>
                    <td className="text-center">
                      {p.diasStock === null ? '—' : (
                        <span className={`badge ${p.diasStock < 7 ? 'badge-danger' : p.diasStock < 15 ? 'badge-warning' : 'badge-success'}`}
                          title={p.diasStock < 7 ? 'Se acaba en menos de una semana' : undefined}>
                          {p.diasStock > 365 ? '+365' : p.diasStock}
                        </span>
                      )}
                    </td>
                    <td className="text-right">{p.sugerido > 0 ? <strong className="red">{p.sugerido}</strong> : <span className="text-muted">0</span>}</td>
                    <td className="text-right hidden-xs">{p.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="nota-arqueo text-muted">
          <strong>Días de stock</strong>: cuánto dura el stock actual al ritmo de venta del período (rojo: menos de 7 días).
          <strong> Comprar</strong>: unidades que faltan para cubrir {objetivo} días de venta.
        </p>
      </Widget>
    </>
  );
}
