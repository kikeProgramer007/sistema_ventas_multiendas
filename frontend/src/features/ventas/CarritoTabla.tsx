import { useState, type Dispatch } from 'react';
import { ControlCantidad } from '@/shared/components/ControlCantidad';
import { InputMonto } from '@/shared/components/InputMonto';
import { nombreEmpaque } from '@/features/productos/empaques';
import { Tooltip } from '@/shared/components/Tooltip';
import { calcularLinea, calcularTotales, maximoLinea, precioLinea, vendePorTira, type AccionCarrito, type LineaCarrito, type LineaProducto } from './carrito';
import { aMonto } from './dinero';
import { VisorImagen } from '@/shared/components/VisorImagen';

interface Props {
  lineas: LineaCarrito[];
  despachar: Dispatch<AccionCarrito>;
}

export function CarritoTabla({ lineas, despachar }: Props) {
  const [foto, setFoto] = useState<{ src: string; titulo: string } | null>(null);
  if (lineas.length === 0) {
    return (
      <div className="carrito-vacio">
        <i className="ace-icon fa fa-shopping-cart" aria-hidden="true" />
        <p>El carrito está vacío.</p>
        <small>Escanea un código de barras, busca por nombre o elige un servicio.</small>
      </div>
    );
  }

  const totales = calcularTotales(lineas);

  return (
    <div className="table-responsive">
      {foto && <VisorImagen src={foto.src} titulo={foto.titulo} onCerrar={() => setFoto(null)} />}
      <table className="table table-condensed tabla-carrito">
        <thead>
          <tr>
            <th>Producto / servicio</th>
            <th className="text-right">Precio</th>
            <th className="text-center">Cantidad</th>
            <th className="text-right">Descuento</th>
            <th className="text-right">Importe</th>
            <th className="text-center">Acción</th>
          </tr>
        </thead>
        <tbody>
          {lineas.map((l) => {
            const calculo = calcularLinea(l);
            const nombre = l.tipo === 'producto' ? l.producto.descripcion : l.servicio.nombre;
            const max = Math.max(1, maximoLinea(l, lineas));
            const errorPrecio = calculo.error === 'Ingresa el precio' || calculo.error === 'Precio no válido' ? calculo.error : null;
            const errorDescuento = errorPrecio ? null : calculo.error;
            return (
              <tr key={l.clave}>
                <td>
                  {l.tipo === 'producto' ? (
                    <div className="producto-con-foto">
                      {l.producto.imagen && (
                        <button type="button" className="miniatura-boton" title="Ver foto" onClick={() => setFoto({ src: l.producto.imagen!, titulo: l.producto.descripcion })}>
                          <img className="miniatura-producto miniatura-venta" src={l.producto.imagen} alt={`Foto de ${l.producto.descripcion}`} />
                        </button>
                      )}
                      <div>
                        <strong className="producto-nombre">{l.producto.descripcion}</strong>
                        <small className="producto-sub">{l.producto.presentacion}</small>
                        <SelectorTira linea={l} despachar={despachar} />
                      </div>
                    </div>
                  ) : (
                    <div className="producto-con-foto">
                      <span className="servicio-icono servicio-icono-carrito"><i className={`ace-icon fa fa-${l.servicio.icono ?? 'stethoscope'}`} aria-hidden="true" /></span>
                      <div>
                        <strong className="producto-nombre">{l.servicio.nombre}</strong>
                        <small className="producto-sub">Servicio</small>
                      </div>
                    </div>
                  )}
                </td>
                <td className={`text-right${errorPrecio ? ' has-error' : ''}`}>
                  {l.tipo === 'producto' ? (
                    aMonto(precioLinea(l))
                  ) : (
                    <InputMonto
                      className="form-control input-sm text-right input-descuento"
                      placeholder="0.00"
                      aria-label={`Precio de ${nombre}`}
                      value={l.precio}
                      autoFocus={l.precio === ''}
                      onChange={(e) => despachar({ tipo: 'precio', clave: l.clave, precio: e.target.value })}
                    />
                  )}
                  {errorPrecio && <small className="help-block">{errorPrecio}</small>}
                </td>
                <td className="text-center">
                  <ControlCantidad
                    valor={l.cantidad}
                    max={max}
                    etiqueta={`Cantidad de ${nombre}`}
                    onCambiar={(v) => v !== '' && despachar({ tipo: 'cantidad', clave: l.clave, cantidad: v })}
                  />
                  {l.tipo === 'producto' && l.cantidad >= max && <small className="text-muted">Máximo en stock</small>}
                  {l.tipo === 'producto' && l.porTira && (
                    <small className="text-muted equivalencia">= {l.cantidad * l.producto.unidadesPorTira} unid.</small>
                  )}
                </td>
                <td className={`text-right${errorDescuento ? ' has-error' : ''}`}>
                  <InputMonto
                    className="form-control input-sm text-right input-descuento"
                    placeholder="0.00"
                    aria-label={`Descuento de ${nombre}`}
                    value={l.descuento}
                    onChange={(e) => despachar({ tipo: 'descuento', clave: l.clave, descuento: e.target.value })}
                  />
                  {errorDescuento && <small className="help-block">{errorDescuento}</small>}
                </td>
                <td className="text-right importe-linea">{aMonto(calculo.total)}</td>
                <td className="text-center">
                  <Tooltip texto={`Quitar ${nombre}`} posicion="left" tono="error">
                    <button type="button" className="btn-icono red" aria-label={`Quitar ${nombre}`}
                      onClick={() => despachar({ tipo: 'quitar', clave: l.clave })}>
                      <i className="ace-icon fa fa-trash-o bigger-130" aria-hidden="true" />
                    </button>
                  </Tooltip>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="fila-total">
            <td colSpan={3} className="text-right">Totales</td>
            <td className="text-right">{totales.descuentos > 0 ? `− ${aMonto(totales.descuentos)}` : '—'}</td>
            <td className="text-right total-carrito">Bs {aMonto(totales.total)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function SelectorTira({ linea, despachar }: { linea: LineaProducto; despachar: Dispatch<AccionCarrito> }) {
  if (!vendePorTira(linea.producto)) return null;
  const opcion = (porTira: boolean, texto: string) => (
    <button
      type="button"
      className={`btn btn-minier ${linea.porTira === porTira ? 'btn-primary' : 'btn-white'}`}
      aria-pressed={linea.porTira === porTira}
      onClick={() => despachar({ tipo: 'cambiarTira', clave: linea.clave, porTira })}
    >
      {texto}
    </button>
  );
  return (
    <span className="btn-group selector-fraccion" role="group" aria-label={`Vender ${linea.producto.descripcion} por`}>
      {opcion(false, 'Unidad')}
      {opcion(true, `${nombreEmpaque(linea.producto.empaque)} x${linea.producto.unidadesPorTira}`)}
    </span>
  );
}
