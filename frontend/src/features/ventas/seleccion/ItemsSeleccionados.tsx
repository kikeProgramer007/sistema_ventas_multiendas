import { useState, type ReactNode } from 'react';
import { ControlCantidad } from '@/shared/components/ControlCantidad';
import { InputMonto } from '@/shared/components/InputMonto';
import { Tooltip } from '@/shared/components/Tooltip';
import { VisorImagen } from '@/shared/components/VisorImagen';
import { aMonto } from '../dinero';
import './seleccion.css';

/** Una fila de la tabla compacta: un producto o un servicio ya elegido. */
export interface FilaSeleccion {
  clave: string;
  nombre: string;
  imagen?: string | null;
  /** Ícono cuando no hay foto (ej. el del rubro o "wrench" para un servicio). */
  icono: string;
  /** Segunda línea: código y precio, o el campo de precio de un servicio. */
  detalle: ReactNode;
  /** Debajo del detalle: avisos de stock, unidad / empaque, etc. */
  extra?: ReactNode;
  cantidad: number;
  max?: number;
  descuento: string;
  total: number;
  error?: string | null;
}

interface Props {
  filas: FilaSeleccion[];
  onCantidad: (clave: string, cantidad: number) => void;
  onDescuento: (clave: string, descuento: string) => void;
  onQuitar: (clave: string) => void;
  /** Botones a la derecha del título (ej. Vaciar). */
  acciones?: ReactNode;
  /** Texto bajo "Aún no agregaste productos." */
  ayudaVacio: ReactNode;
}

// Ítems elegidos en el panel derecho (Nueva venta y Cotizaciones): foto, nombre, cantidad, descuento y total.
export function ItemsSeleccionados({ filas, onCantidad, onDescuento, onQuitar, acciones, ayudaVacio }: Props) {
  const [foto, setFoto] = useState<{ src: string; titulo: string } | null>(null);
  return (
    <>
      <div className="sel-items-titulo">
        <span>
          <i className="ace-icon fa fa-list-ul" aria-hidden="true" /> Ítems seleccionados
        </span>
        <div className="sel-items-acciones">
          <span className="badge badge-info">{filas.length}</span>
          {acciones}
        </div>
      </div>
      {filas.length === 0 ? (
        <div className="sel-items-vacio">
          <i className="ace-icon fa fa-shopping-basket" aria-hidden="true" />
          <p>Aún no agregaste productos.</p>
          <small>{ayudaVacio}</small>
        </div>
      ) : (
        <div className="sel-items">
          {foto && <VisorImagen src={foto.src} titulo={foto.titulo} onCerrar={() => setFoto(null)} />}
          <table className="table table-condensed tabla-sel-items">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="text-center sel-col-cant">Cant.</th>
                <th className="text-right sel-col-desc">Desc.</th>
                <th className="text-right sel-col-total">Total</th>
                <th className="sel-col-quitar">
                  <span className="sr-only">Quitar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.clave} className={f.error ? 'sel-item-error' : undefined}>
                  <td className="sel-item-producto">
                    <div className="sel-item-producto-in">
                    {f.imagen ? (
                      <button
                        type="button"
                        className="sel-item-foto"
                        title="Ver foto"
                        onClick={() => setFoto({ src: f.imagen!, titulo: f.nombre })}
                      >
                        <img src={f.imagen} alt={`Foto de ${f.nombre}`} />
                      </button>
                    ) : (
                      <span className="sel-item-foto" aria-hidden="true">
                        <i className={`ace-icon fa fa-${f.icono}`} />
                      </span>
                    )}
                    <span className="sel-item-texto">
                      <strong title={f.nombre}>{f.nombre}</strong>
                      <small>{f.detalle}</small>
                      {f.extra}
                      {f.error && <small className="text-danger">{f.error}</small>}
                    </span>
                    </div>
                  </td>
                  <td className="text-center">
                    <ControlCantidad
                      valor={f.cantidad}
                      max={f.max}
                      etiqueta={`Cantidad de ${f.nombre}`}
                      onCambiar={(v) => v !== '' && onCantidad(f.clave, v)}
                    />
                  </td>
                  <td className="text-right">
                    <InputMonto
                      className="form-control input-sm text-right sel-item-descuento"
                      placeholder="0.00"
                      aria-label={`Descuento de ${f.nombre}`}
                      value={f.descuento}
                      onChange={(e) => onDescuento(f.clave, e.target.value)}
                    />
                  </td>
                  <td className="text-right sel-item-total">{aMonto(f.total)}</td>
                  <td className="text-center">
                    <Tooltip texto="Quitar" posicion="left" tono="error">
                      <button type="button" className="btn-icono red" aria-label={`Quitar ${f.nombre}`} onClick={() => onQuitar(f.clave)}>
                        <i className="ace-icon fa fa-trash-o" aria-hidden="true" />
                      </button>
                    </Tooltip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** Campo de precio dentro de la fila (servicios con precio libre). */
export function PrecioEnFila({
  nombre,
  valor,
  error,
  onCambiar,
  autoFocus,
}: {
  nombre: string;
  valor: string;
  error?: boolean;
  onCambiar: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <InputMonto
      className={`form-control input-sm text-right sel-item-precio${error ? ' has-error' : ''}`}
      placeholder="Precio"
      aria-label={`Precio de ${nombre}`}
      value={valor}
      autoFocus={autoFocus}
      onChange={(e) => onCambiar(e.target.value)}
    />
  );
}
