import type { ReactNode } from 'react';
import { perfil } from '@/features/tienda/perfil';
import { InputMonto } from '@/shared/components/InputMonto';
import { repartirPago, type Totales } from './carrito';
import { aCentavos, aMonto } from './dinero';
import { SelectorCliente } from './SelectorCliente';
import type { ClienteVenta, MetodoPago } from './types';

interface Props {
  totales: Totales;
  cliente: ClienteVenta;
  onCambiarCliente: (c: ClienteVenta) => void;
  metodo: MetodoPago;
  onCambiarMetodo: (m: MetodoPago) => void;
  /** Monto por QR en pago mixto (texto del input). */
  montoQr: string;
  onCambiarQr: (texto: string) => void;
  recibido: string;
  onCambiarRecibido: (texto: string) => void;
  cobrando: boolean;
  onCobrar: () => void;
  hayLineas: boolean;
  /** Botón a la izquierda de Cobrar (ej. Vaciar, solo ícono). */
  accionIzquierda?: ReactNode;
  /** Sin cliente, resumen ni total: los muestra el panel de ítems seleccionados (Nueva venta). */
  compacto?: boolean;
}

/** Billetes bolivianos más comunes para cobrar con un clic. */
const BILLETES = [10, 20, 50, 100, 200];

const METODOS: { id: MetodoPago; texto: string; icono: string }[] = [
  { id: 'efectivo', texto: 'Efectivo', icono: 'money' },
  { id: 'qr', texto: 'QR', icono: 'qrcode' },
  { id: 'mixto', texto: 'Mixto', icono: 'exchange' },
];

export function PanelCobro(props: Props) {
  const { totales, recibido, metodo } = props;
  const reparto = repartirPago(totales.total, metodo, props.montoQr);
  const conEfectivo = reparto.efectivo > 0 && metodo !== 'qr';
  const recibidoCentavos = aCentavos(recibido);
  const recibidoValido = recibido.trim() === '' || recibidoCentavos !== null;
  const falta = conEfectivo && recibido.trim() !== '' && recibidoCentavos !== null && recibidoCentavos < reparto.efectivo;
  const cambio = conEfectivo && recibido.trim() !== '' && recibidoCentavos !== null && !falta ? recibidoCentavos - reparto.efectivo : null;
  const puedeCobrar =
    props.hayLineas && !totales.hayErrores && reparto.error === null && (!conEfectivo || (recibido.trim() !== '' && recibidoValido && !falta)) && !props.cobrando;
  // Billetes que alcanzan para pagar la parte en efectivo (dos opciones, junto a "Exacto").
  const sugeridos = BILLETES.filter((b) => b * 100 > reparto.efectivo).slice(0, 2);
  const recibidoActual = recibidoCentavos;

  return (
    <div className={`panel-cobro${props.compacto ? ' panel-cobro-compacto' : ''}`}>
      {!props.compacto && (
        <>
          <div className="cobro-seccion">
            <span className="cobro-etiqueta">
              <i className="ace-icon fa fa-user" aria-hidden="true" /> Cliente
            </span>
            <SelectorCliente cliente={props.cliente} onCambiar={props.onCambiarCliente} />
          </div>

          <dl className="cobro-resumen">
            <div>
              <dt>
                <i className="ace-icon fa fa-cube" aria-hidden="true" /> Productos
              </dt>
              <dd>{totales.unidades} unid.</dd>
            </div>
            {perfil.servicios && (
              <div>
                <dt>
                  <i className="ace-icon fa fa-stethoscope" aria-hidden="true" /> Servicios
                </dt>
                <dd>Bs {aMonto(totales.servicios)}</dd>
              </div>
            )}
            {totales.descuentos > 0 && (
              <div className="descuento">
                <dt>
                  <i className="ace-icon fa fa-tag" aria-hidden="true" /> Descuentos
                </dt>
                <dd>- Bs {aMonto(totales.descuentos)}</dd>
              </div>
            )}
            <div className="cobro-subtotal">
              <dt>
                <i className="ace-icon fa fa-list-alt" aria-hidden="true" /> Subtotal
              </dt>
              <dd>Bs {aMonto(totales.subtotal)}</dd>
            </div>
          </dl>

          <div className="cobro-total">
            <span>Total a cobrar</span>
            <strong>Bs {aMonto(totales.total)}</strong>
          </div>
        </>
      )}

      <div className="cobro-seccion">
        <span className="cobro-etiqueta">
          <i className="ace-icon fa fa-credit-card" aria-hidden="true" /> Forma de pago
        </span>
        <div className="metodos-cobro" role="group" aria-label="Forma de pago">
          {METODOS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`metodo-cobro${metodo === m.id ? ' activo' : ''}`}
              aria-pressed={metodo === m.id}
              onClick={() => props.onCambiarMetodo(m.id)}
            >
              <i className={`ace-icon fa fa-${m.icono}`} aria-hidden="true" /> {m.texto}
              {metodo === m.id && <i className="ace-icon fa fa-check-circle metodo-cobro-marca" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </div>

      {metodo === 'qr' && props.hayLineas && (
        <div className="alert alert-info alerta-compacta cobro-qr">
          <i className="ace-icon fa fa-qrcode" aria-hidden="true" /> Cobra <strong>Bs {aMonto(totales.total)}</strong> por QR y confirma el
          pago antes de registrar.
        </div>
      )}

      {metodo !== 'qr' && (
        <div className="cobro-montos">
          {metodo === 'mixto' && (
            <>
              <div className={`cobro-fila${reparto.error && props.montoQr.trim() ? ' has-error' : ''}`}>
                <label htmlFor="monto-qr">
                  <i className="ace-icon fa fa-qrcode" aria-hidden="true" /> Monto pagado por QR
                </label>
                <InputMonto
                  id="monto-qr"
                  className="form-control text-right"
                  placeholder="Bs 0.00"
                  value={props.montoQr}
                  onChange={(e) => props.onCambiarQr(e.target.value)}
                  disabled={!props.hayLineas}
                />
              </div>
              {reparto.error && props.montoQr.trim() && <small className="help-block cobro-error">{reparto.error}</small>}
              <div className="cobro-fila">
                <span>
                  <i className="ace-icon fa fa-money" aria-hidden="true" /> Saldo pendiente en efectivo
                </span>
                {/* Se calcula solo: total − QR */}
                <output className="cobro-calculado" aria-live="polite">
                  Bs {aMonto(reparto.error ? totales.total : reparto.efectivo)}
                </output>
              </div>
            </>
          )}
          <div className={`cobro-fila${!recibidoValido || falta ? ' has-error' : ''}`}>
            <label htmlFor="recibido">
              <i className="ace-icon fa fa-money" aria-hidden="true" /> Efectivo recibido
            </label>
            <InputMonto
              id="recibido"
              className="form-control text-right"
              placeholder="Bs 0.00"
              value={recibido}
              onChange={(e) => props.onCambiarRecibido(e.target.value)}
              disabled={!props.hayLineas}
            />
          </div>
          {!recibidoValido && <small className="help-block cobro-error">Monto no válido</small>}
          {props.hayLineas && conEfectivo && (
            <div className="billetes">
              <button
                type="button"
                className={`billete${recibidoActual === reparto.efectivo ? ' activo' : ''}`}
                onClick={() => props.onCambiarRecibido(aMonto(reparto.efectivo))}
              >
                Exacto
              </button>
              {sugeridos.map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`billete${recibidoActual === b * 100 ? ' activo' : ''}`}
                  onClick={() => props.onCambiarRecibido(String(b))}
                >
                  {b}
                </button>
              ))}
            </div>
          )}
          {conEfectivo && (
            <div className={`cobro-cambio${falta ? ' cobro-falta' : cambio === null ? ' cobro-cambio-vacio' : ''}`} aria-live="polite">
              <span>
                <i className="ace-icon fa fa-database" aria-hidden="true" /> {falta ? 'Falta' : 'Cambio'}
              </span>
              <strong>Bs {falta && recibidoCentavos !== null ? aMonto(reparto.efectivo - recibidoCentavos) : aMonto(cambio ?? 0)}</strong>
            </div>
          )}
        </div>
      )}

      <div className={props.accionIzquierda ? "cobro-botones" : undefined}>
        {props.accionIzquierda}
        <button type="button" className="btn btn-success btn-block btn-cobrar" disabled={!puedeCobrar} onClick={props.onCobrar}>
          {props.cobrando ? (
            <>
              <i className="ace-icon fa fa-spinner fa-spin" aria-hidden="true" /> Registrando…
            </>
          ) : (
            <>
              <i className="ace-icon fa fa-check" aria-hidden="true" /> Confirmar cobro
            </>
          )}
        </button>
      </div>
    </div>
  );
}
