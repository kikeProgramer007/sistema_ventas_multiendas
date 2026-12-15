import {perfil} from '@/features/tienda/perfil';
import { iconoProducto } from '@/features/tienda/perfil';
import { useMemo, useState } from 'react';
import { Modal } from '@/shared/components/Modal';
import { Tooltip } from '@/shared/components/Tooltip';
import { notificar } from '@/shared/utils/notificar';
import { reproducirSonido } from '@/shared/utils/sonidos';
import { BuscadorProductosCompra } from './BuscadorProductosCompra';
import { ControlCantidad } from '@/shared/components/ControlCantidad';
import { InputMonto } from '@/shared/components/InputMonto';
import { CampoFecha } from '@/shared/components/CampoFecha';
import { hoyISO } from '@/features/ventas/fechas';
import { useRegistrarCompra } from './hooks';
import { SelectorProveedor } from '@/features/proveedores/SelectorProveedor';
import type { ItemCompraPayload, MetodoPagoCompra, ProductoCompra } from './types';
import { PagoCompra, repartirPagoCompra } from './PagoCompra';
import { useConfiguracion } from '@/features/configuracion/hooks';
import { useTurnoActual } from '@/features/caja/turnos';
import { Interruptor } from '@/shared/components/Interruptor';

interface Linea {
  clave: number;
  producto: ProductoCompra;
  cantidad: string;
  costo: string;
  vence: boolean;
  vencimiento: string;
}

const MONTO = /^\d{1,8}(\.\d{1,2})?$/;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function erroresDe(l: Linea) {
  return {
    cantidad: !/^[1-9]\d*$/.test(l.cantidad.trim()),
    costo: l.costo.trim() !== '' && !MONTO.test(l.costo.trim()),
    vencimiento: l.vence && !ISO.test(l.vencimiento),
  };
}

const aCentavos = (v: string) => Math.round(Number(v || 0) * 100);
const aMonto = (c: number) => (c / 100).toFixed(2);

/**
 * Modal de compra: la única forma de ingresar mercadería (proveedor y factura opcionales; un lote por línea).
 * Fecha de compra en cabecera (hoy por defecto) y se aplica a todos los lotes.
 */
export function NuevaCompraModal({ onCerrar }: { onCerrar: () => void }) {
  const [proveedorId, setProveedorId] = useState<number | null>(null);
  const [fechaCompra, setFechaCompra] = useState(hoyISO);
  const [observacion, setObservacion] = useState('');
  const [metodoPago, setMetodoPago] = useState<MetodoPagoCompra>('efectivo');
  const [montoQr, setMontoQr] = useState('');
  // Configuración > Control de caja habilita el switch; en cada compra se decide si el efectivo sale de la caja.
  const opcionCaja = useConfiguracion().data?.comprasDescuentanCaja ?? false;
  const [descontarDeCaja, setDescontarDeCaja] = useState(false);
  const descuentaCaja = opcionCaja && descontarDeCaja;
  const turno = useTurnoActual(opcionCaja);
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [intentado, setIntentado] = useState(false);
  const [siguiente, setSiguiente] = useState(1);
  const registrar = useRegistrarCompra();

  const agregar = (producto: ProductoCompra) => {
    reproducirSonido('venta');
    const costo = producto.delProveedor?.costo ?? producto.precioCompra;
    const clave = siguiente;
    setLineas((ls) => [
      ...ls,
      {
        clave,
        producto,
        cantidad: '1',
        costo: costo === '0.00' ? '' : costo,
        vence: perfil.vencimientos,
        vencimiento: '',
      },
    ]);
    setSiguiente((n) => n + 1);
    setTimeout(() => document.getElementById(`compra-cant-${clave}`)?.focus(), 50);
  };

  const cambiar = (clave: number, cambios: Partial<Linea>) =>
    setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));
  const quitar = (clave: number) => setLineas((ls) => ls.filter((l) => l.clave !== clave));

  const resumen = useMemo(() => {
    const unidades = lineas.reduce((s, l) => s + (Number(l.cantidad) || 0), 0);
    const total = lineas.reduce((s, l) => s + (Number(l.cantidad) || 0) * aCentavos(l.costo), 0);
    return { productos: lineas.length, unidades, total };
  }, [lineas]);

  const fechaInvalida = !ISO.test(fechaCompra);
  const conErrores = fechaInvalida || lineas.some((l) => Object.values(erroresDe(l)).some(Boolean));

  const intentarCerrar = async () => {
    if (registrar.isPending) return;
    if (lineas.length && !(await notificar.confirmar('¿Cerrar sin registrar?', 'Se perderán los productos que agregaste a esta compra.', 'Sí, cerrar'))) return;
    onCerrar();
  };

  const guardar = async () => {
    setIntentado(true);
    if (lineas.length === 0) return notificar.error('Agrega al menos un producto');
    if (conErrores) return notificar.error('Revisa los campos marcados en rojo');
    const reparto = repartirPagoCompra(metodoPago, montoQr, resumen.total);
    if (reparto.error) return notificar.error(reparto.error);
    if (descuentaCaja && turno.data === null) {
      return notificar.error('Abre tu caja para descontar la compra de la caja, o desmarca "Descontar de caja".');
    }
    const items: ItemCompraPayload[] = lineas.map((l) => ({
      productoId: l.producto.id,
      cantidad: Number(l.cantidad),
      costo: l.costo.trim() || '0',
      vencimiento: l.vence ? l.vencimiento : null,
      comprado: fechaCompra,
    }));
    try {
      const compra = await registrar.mutateAsync({
        proveedorId,
        documento: '',
        observacion: observacion.trim(),
        fecha: fechaCompra,
        items,
        metodoPago,
        ...(metodoPago === 'mixto' ? { pagoEfectivo: (reparto.efectivo / 100).toFixed(2) } : {}),
        descontarDeCaja: descuentaCaja,
      });
      notificar.exito(`Compra N° ${String(compra.id).padStart(5, '0')} registrada. El stock ya está disponible para la venta.`);
      onCerrar();
    } catch (error) {
      notificar.error(error);
    }
  };

  return (
    <Modal
      abierto
      tamano="full"
      icono="truck"
      titulo="Nueva compra"
      onCerrar={() => void intentarCerrar()}
      ocupado={registrar.isPending}
      classNameDialogo="modal-ingreso-stock"
      pie={
        <div className="ingreso-stock-pie">
          <span className="text-muted">
            {lineas.length === 0
              ? 'La fecha de compra de arriba se guarda en todos los lotes.'
              : `${resumen.productos} producto${resumen.productos === 1 ? '' : 's'} · ${resumen.unidades} unid. · Bs ${aMonto(resumen.total)}`}
          </span>
          <div className="ingreso-stock-acciones">
            <button type="button" className="btn btn-default" disabled={registrar.isPending} onClick={() => void intentarCerrar()}>
              Cancelar
            </button>
            <button type="button" className="btn btn-success" disabled={registrar.isPending || lineas.length === 0} onClick={() => void guardar()}>
              <i className={`ace-icon fa ${registrar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Registrar compra
            </button>
          </div>
        </div>
      }
    >
      <p className="ingreso-stock-ayuda text-muted">
        Registra aquí toda la mercadería que llega: el proveedor y la factura son opcionales.
      </p>

      <div className="row datos-compra ingreso-stock-datos">
        <div className="col-sm-4">
          <div className="form-group form-group-sm">
            <label htmlFor="proveedor">Proveedor</label>
            <SelectorProveedor id="proveedor" valor={proveedorId} onCambiar={setProveedorId} />
          </div>
        </div>
        <div className="col-sm-4">
          <div className={`form-group form-group-sm${intentado && fechaInvalida ? ' has-error' : ''}`}>
            <label htmlFor="fecha-compra">Fecha de compra</label>
            <CampoFecha
              id="fecha-compra"
              tamano="sm"
              ariaLabel="Fecha de compra"
              permitirVacio={false}
              valor={fechaCompra}
              onCambiar={setFechaCompra}
            />
            <span className="help-block" style={{ marginBottom: 0 }}>Se aplica a todos los productos de esta compra.</span>
          </div>
        </div>
        <div className="col-sm-4">
          <div className="form-group form-group-sm">
            <label htmlFor="observacion">Observación</label>
            <input
              id="observacion"
              className="form-control"
              maxLength={300}
              placeholder="Opcional"
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="padding-buscador ingreso-stock-buscador">
        <BuscadorProductosCompra onAgregar={agregar} proveedorId={proveedorId} />
      </div>

      {lineas.length === 0 ? (
        <p className="carrito-vacio text-muted ingreso-stock-vacio">
          <i className="ace-icon fa fa-truck bigger-200" aria-hidden="true" /><br />
          {proveedorId
            ? 'Haz clic en el buscador para ver lo que sueles comprarle a este proveedor, o escribe el producto.'
            : 'Elige un proveedor arriba para sugerirte lo que le sueles comprar, o busca el producto aquí.'}
        </p>
      ) : (
        <div className="table-responsive ingreso-stock-tabla">
          <table className="table table-bordered table-condensed tabla-compra tabla-ingreso-stock">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="col-cant">Cantidad</th>
                <th className="col-monto">P. compra</th>
                {perfil.vencimientos&&<th className="col-vence">Vence</th>}
                <th className="col-subtotal text-right">Subtotal</th>
                <th className="col-quitar"><span className="sr-only">Quitar</span></th>
              </tr>
            </thead>
            <tbody>
              {lineas.map((l) => {
                const e = intentado
                  ? erroresDe(l)
                  : { cantidad: false, costo: false, vencimiento: false };
                return (
                  <tr key={l.clave}>
                    <td>
                      <div className="celda-producto">
                        <span className="resultado-foto foto-chica" aria-hidden="true">
                          {l.producto.imagen ? <img src={l.producto.imagen} alt="" /> : <i className={`ace-icon fa fa-${iconoProducto()}`} />}
                        </span>
                        <span>
                          <strong className="producto-nombre">{l.producto.descripcion}</strong>
                          <small className="producto-sub">
                            {l.producto.presentacion}
                            {l.producto.laboratorio && <> · <span className="resultado-lab">{l.producto.laboratorio}</span></>}
                            {' · '}stock {l.producto.existencia} unid.
                          </small>
                        </span>
                      </div>
                    </td>
                    <td className={e.cantidad ? 'has-error' : undefined}>
                      <ControlCantidad
                        id={`compra-cant-${l.clave}`}
                        etiqueta="Cantidad"
                        invalido={e.cantidad}
                        valor={l.cantidad === '' ? '' : Number(l.cantidad)}
                        onCambiar={(v) => cambiar(l.clave, { cantidad: String(v) })}
                      />
                    </td>
                    <td className={e.costo ? 'has-error' : undefined}>
                      <InputMonto
                        className="form-control input-sm"
                        placeholder="0.00"
                        aria-label="Precio de compra"
                        value={l.costo}
                        onChange={(ev) => cambiar(l.clave, { costo: ev.target.value })}
                      />
                    </td>
                    {perfil.vencimientos&&<td className={e.vencimiento ? 'has-error' : undefined}>
                      <div className="vence-celda">
                        <CampoFecha
                          tamano="sm"
                          ariaLabel="Vencimiento"
                          disabled={!l.vence}
                          valor={l.vencimiento}
                          onCambiar={(v) => cambiar(l.clave, { vencimiento: v })}
                        />
                        <label className="no-vence" title="Marcar si este ingreso no controla vencimiento">
                          <input
                            type="checkbox"
                            checked={!l.vence}
                            onChange={(ev) => cambiar(l.clave, { vence: !ev.target.checked, vencimiento: '' })}
                          />{' '}
                          No vence
                        </label>
                      </div>
                    </td>}
                    <td className="text-right col-subtotal">{aMonto((Number(l.cantidad) || 0) * aCentavos(l.costo))}</td>
                    <td className="col-quitar">
                      <Tooltip texto={`Quitar ${l.producto.descripcion}`} posicion="left" tono="error">
                        <button type="button" className="btn-icono red" aria-label={`Quitar ${l.producto.descripcion}`} onClick={() => quitar(l.clave)}>
                          <i className="ace-icon fa fa-times bigger-120" aria-hidden="true" />
                        </button>
                      </Tooltip>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="fila-total-compra">
                <td colSpan={perfil.vencimientos?4:3} className="text-right">
                  Total de la compra
                </td>
                <td className="text-right col-subtotal">Bs {aMonto(resumen.total)}</td>
                <td className="col-quitar" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {lineas.length > 0 && (
        <div className="pie-compra">
          {opcionCaja ? (
            <div className="descontar-caja">
              <Interruptor id="compra-descontar-caja" checked={descuentaCaja}
                onChange={(e) => setDescontarDeCaja(e.target.checked)}
                etiqueta="Descontar de caja" />
              <small className="help-block">
                {descuentaCaja
                  ? textoDescuento(metodoPago, repartirPagoCompra(metodoPago, montoQr, resumen.total))
                  : 'Márcalo si pagas al proveedor con el dinero de tu caja (efectivo del cajón o la cuenta QR).'}
              </small>
            </div>
          ) : (
            <span />
          )}
          <div className="pago-compra-panel">
            <span className="control-label-pago">Forma de pago</span>
            <PagoCompra metodo={metodoPago} onCambiarMetodo={setMetodoPago} montoQr={montoQr} onCambiarQr={setMontoQr}
              total={resumen.total} descuentaCaja={descuentaCaja} turno={turno.data} intentado={intentado} />
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Qué sale de la caja al marcar "Descontar de caja". */
function textoDescuento(metodo: MetodoPagoCompra, r: { efectivo: number; qr: number }) {
  const bs = (c: number) => `Bs ${(c / 100).toFixed(2)}`;
  if (metodo === 'efectivo') return `${bs(r.efectivo)} salen del cajón y se restan del efectivo esperado al cerrar.`;
  if (metodo === 'qr') return `${bs(r.qr)} salen de la cuenta QR y se restan del QR esperado al cerrar.`;
  return `${bs(r.efectivo)} salen del cajón y ${bs(r.qr)} de la cuenta QR; se restan de lo esperado al cerrar.`;
}
