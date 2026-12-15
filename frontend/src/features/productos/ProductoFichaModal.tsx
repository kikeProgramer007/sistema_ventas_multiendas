import { useState, type ReactNode } from 'react';
import { Modal } from '@/shared/components/Modal';
import { AlertaError } from '@/shared/components/AlertaError';
import { useLotesProducto } from './hooks';
import { formatearFecha } from './fechas';
import { nombreEmpaque } from './empaques';
import { Vencimiento } from '../inventario/Vencimiento';
import type { Producto } from './types';
import { muestraLotes } from '@/features/tienda/perfil';

export type PestanaFicha = 'datos' | 'lotes';

interface Props {
  producto: Producto;
  pestanaInicial?: PestanaFicha;
  onCerrar: () => void;
  /** Sin permiso para editar, no aparece el botón. */
  onEditar?: (producto: Producto) => void;
  onContar: (producto: Producto) => void;
}

/** Ficha de solo lectura del producto: sus datos y los lotes con stock (vencimiento, costo, compra de origen). */
export function ProductoFichaModal({ producto: p, pestanaInicial = 'datos', onCerrar, onEditar, onContar }: Props) {
  const [pestana, setPestana] = useState<PestanaFicha>(muestraLotes() ? pestanaInicial : 'datos');
  const lotes = useLotesProducto(p.id);

  const pestanas: { id: PestanaFicha; icono: string; texto: string }[] = [
    { id: 'datos', icono: 'info-circle', texto: 'Datos' },
    ...(muestraLotes() ? [{ id: 'lotes' as const, icono: 'cubes', texto: `Lotes (${p.lotesConStock})` }] : []),
  ];

  return (
    <Modal abierto tamano="lg" icono="search-plus" titulo={p.descripcion} onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>
          <button type="button" className="btn btn-sm btn-warning" onClick={() => onContar(p)}>
            <i className="ace-icon fa fa-sliders" aria-hidden="true" /> Contar stock
          </button>
          {onEditar && (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => onEditar(p)}>
              <i className="ace-icon fa fa-pencil" aria-hidden="true" /> Editar
            </button>
          )}
        </>
      }>
      <ul className="nav nav-tabs pestanas-reporte ficha-pestanas" role="tablist">
        {pestanas.map(({ id, icono, texto }) => (
          <li key={id} className={pestana === id ? 'active' : undefined} role="presentation">
            <a href={`#${id}`} role="tab" aria-selected={pestana === id} onClick={(e) => { e.preventDefault(); setPestana(id); }}>
              <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" /> {texto}
            </a>
          </li>
        ))}
      </ul>

      <div className="ficha-contenido" role="tabpanel">
        {pestana === 'datos' ? (
          <div className="ficha-datos">
            {p.imagen && <img className="ficha-foto" src={p.imagen} alt={p.descripcion} />}
            <dl className="ficha-lista">
              <Dato titulo={p.repuesto ? 'Código de tienda' : 'Código'}><span className="codigo-barras">{p.codigo}</span></Dato>
              {p.nombreGenerico && <Dato titulo="Nombre genérico">{p.nombreGenerico}</Dato>}
              {p.repuesto?<>{Object.entries({'Código de producto':p.repuesto.parte,Marca:p.repuesto.marca,'Código OEM':p.repuesto.oem,'Código de referencia':p.repuesto.referencias,'Medidas internas':p.repuesto.medidas,'Descripción del artículo':p.repuesto.articulo,Ubicación:p.repuesto.ubicacion,Procedencia:p.repuesto.procedencia,Compatibilidad:p.repuesto.aplicaciones}).map(([k,v])=>v&&<Dato key={k} titulo={k}>{v}</Dato>)}</>:<Dato titulo="Laboratorio">{p.laboratorio?.nombre}</Dato>}
              <Dato titulo="Tipo">{p.tipo.nombre}</Dato>
              <Dato titulo="Presentación">{p.presentacion.nombre}</Dato>
              <Dato titulo="Precio de venta">Bs {p.precio} <span className="text-muted">por unidad</span></Dato>
              {p.precioTira && (
                <Dato titulo={`Venta por ${nombreEmpaque(p.empaque).toLowerCase()}`}>
                  Bs {p.precioTira} <span className="text-muted">({p.unidadesPorTira} unidades)</span>
                </Dato>
              )}
              <Dato titulo="Precio de compra">Bs {p.precioCompra} <span className="text-muted">por unidad</span></Dato>
              <Dato titulo="Stock">
                <strong>{p.existencia}</strong> unidades <span className="text-muted">(mínimo {p.stockMinimo})</span>
              </Dato>
              {muestraLotes() && (
                <Dato titulo="Próximo vencimiento">
                  {p.vence ? <Vencimiento fecha={p.vence.fecha} estado={p.vence.estado} enLinea /> : <span className="text-muted">No controla vencimiento</span>}
                </Dato>
              )}
            </dl>
          </div>
        ) : lotes.isError ? (
          <AlertaError error={lotes.error} />
        ) : !lotes.data ? (
          <p className="text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando lotes…</p>
        ) : lotes.data.lotes.length === 0 ? (
          <p className="text-muted ficha-vacio">No hay lotes con stock. La mercadería entra con <strong>Nueva compra</strong>.</p>
        ) : (
          <>
            <div className="table-responsive">
              <table className="table table-striped table-bordered table-condensed ficha-lotes">
                <thead>
                  <tr>
                    <th>N° de lote</th>
                    <th>Vence</th>
                    <th className="text-center">Quedan</th>
                    <th className="text-right">Costo c/u</th>
                    <th>De dónde vino</th>
                  </tr>
                </thead>
                <tbody>
                  {lotes.data.lotes.map((l) => (
                    <tr key={l.id}>
                      <td>{l.numero || <span className="text-muted">No registrado</span>}</td>
                      <td>
                        {l.vencimiento ? <Vencimiento fecha={l.vencimiento} estado={l.estado} enLinea /> : <span className="text-muted">Sin fecha</span>}
                      </td>
                      <td className="text-center"><strong>{l.existencia}</strong> <span className="text-muted">unid.</span></td>
                      <td className="text-right">{l.costo}</td>
                      <td>
                        {l.compra ? (
                          <>
                            Compra{l.compra.documento && ` ${l.compra.documento}`}
                            {l.comprado && <span className="text-muted"> del {formatearFecha(l.comprado)}</span>}
                            {l.compra.proveedor && <small className="producto-sub">{l.compra.proveedor}</small>}
                          </>
                        ) : (
                          <>
                            Stock inicial
                            <small className="producto-sub">Cargado sin compra (importación o conteo)</small>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={2} className="text-right">Total en stock</th>
                    <th className="text-center">{lotes.data.lotes.reduce((suma, l) => suma + l.existencia, 0)} <span className="text-muted">unid.</span></th>
                    <th colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="text-muted ficha-nota">
              <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> Al vender, sale primero el lote que vence antes; los lotes sin fecha salen al final.
              Se marca <span className="vencimiento-por_vencer">por vencer</span> cuando faltan {lotes.data.diasPorVencer} días o menos (se cambia en Configuración).
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}

function Dato({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <>
      <dt>{titulo}</dt>
      <dd>{children}</dd>
    </>
  );
}
