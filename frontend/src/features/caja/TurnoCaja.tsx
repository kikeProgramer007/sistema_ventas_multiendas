import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/shared/components/Modal';
import { notificar } from '@/shared/utils/notificar';
import { aCentavos, aMonto } from '@/features/ventas/dinero';
import { formatearFechaHora, formatearFechaHoraCorta } from '@/features/ventas/fechas';
import { ventasApi } from '@/features/ventas/api';
import { TicketVisor } from '@/features/ventas/TicketVisor';
import { VisorPdf } from '@/shared/components/VisorPdf';
import { turnosApi, useAbrirCaja, useCerrarCaja, type TurnoCaja } from './turnos';
import { AlertaError } from '@/shared/components/AlertaError';
import { Tooltip } from '@/shared/components/Tooltip';
import { InputMonto } from '@/shared/components/InputMonto';

const montoValido = (t: string) => aCentavos(t) !== null;

// ---------------------------------------------------------------------------
// Apertura: se pide el fondo de cambio con el que empieza la caja.
// En "Nueva venta" no se puede cerrar (hace falta la caja para vender); desde el arqueo sí.
export function AbrirCajaModal({ onCerrar }: { onCerrar?: () => void } = {}) {
  const [monto, setMonto] = useState('');
  const [montoQr, setMontoQr] = useState('');
  const abrir = useAbrirCaja();
  const valido = montoValido(monto);
  const validoQr = montoValido(montoQr);
  const total = (aCentavos(monto) ?? 0) + (aCentavos(montoQr) ?? 0);
  const enviar = async () => {
    if (!valido || !validoQr) return;
    try {
      await abrir.mutateAsync({ montoInicial: aMonto(aCentavos(monto) ?? 0), montoInicialQr: aMonto(aCentavos(montoQr) ?? 0) });
      notificar.exito('Caja abierta');
      onCerrar?.();
    } catch (e) {
      notificar.error(e);
    }
  };
  return (
    <Modal abierto tamano="sm" icono="unlock" titulo="Abrir caja" onCerrar={onCerrar ?? (() => undefined)} ocupado={!onCerrar || abrir.isPending}
      pie={
        <>
        {onCerrar && <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cancelar</button>}
        <button type="button" className="btn btn-sm btn-primary" disabled={!valido || !validoQr || abrir.isPending} onClick={() => void enviar()}>
          <i className={`ace-icon fa ${abrir.isPending ? 'fa-spinner fa-spin' : 'fa-unlock'}`} aria-hidden="true" /> Abrir caja
        </button>
        </>
      }>
      <form onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <p className="text-muted">{onCerrar ? 'Abre tu caja con el dinero de cambio que tienes en el cajón.' : 'Para vender, primero abre tu caja con el dinero de cambio que tienes en el cajón.'}</p>
        <div className={`form-group form-group-sm${valido ? '' : ' has-error'}`}>
          <label htmlFor="fondoCaja">Fondo inicial (efectivo en el cajón)</label>
          <div className="input-group">
            <span className="input-group-addon">Bs</span>
            <InputMonto id="fondoCaja" className="form-control text-right" placeholder="0.00" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} />
          </div>
          {!valido && <small className="help-block">Monto no válido</small>}
        </div>
        <div className={`form-group form-group-sm${validoQr ? '' : ' has-error'}`}>
          <label htmlFor="fondoQr">Saldo en la cuenta QR</label>
          <div className="input-group">
            <span className="input-group-addon"><i className="ace-icon fa fa-qrcode" aria-hidden="true" /> Bs</span>
            <InputMonto id="fondoQr" className="form-control text-right" placeholder="0.00" value={montoQr} onChange={(e) => setMontoQr(e.target.value)} />
          </div>
          {validoQr ? (
            <small className="help-block">Lo que muestra la app del banco ahora (referencia; si no lo sabes, deja 0).</small>
          ) : (
            <small className="help-block">Monto no válido</small>
          )}
        </div>
        <p className="fondo-total-caja">Fondo total inicial <strong>Bs {aMonto(total)}</strong></p>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Barra de la caja abierta: hora, fondo, efectivo esperado; mis ventas, ticket de caja y cerrar caja.
export function BarraTurno({ turno, onCerrada, onElegir }: { onElegir?: () => void; turno: TurnoCaja; onCerrada: (t: TurnoCaja) => void }) {
  const [verMias, setVerMias] = useState(false);
  const [verTicket, setVerTicket] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  return (
    <div className="barra-turno">
      <span className="barra-turno-dato"><i className="ace-icon fa fa-unlock" aria-hidden="true" /> Caja abierta <strong>{formatearFechaHoraCorta(turno.abiertaEn)}</strong></span>
      <span className="barra-turno-dato hidden-xs"><i className="ace-icon fa fa-database" aria-hidden="true" /> Fondo <strong>Bs {turno.fondoInicialTotal}</strong></span>
      <span className="barra-turno-dato"><i className="ace-icon fa fa-shopping-cart" aria-hidden="true" /> Ventas <strong>{turno.ventas}</strong></span>
      <span className="barra-turno-dato hidden-xs"><i className="ace-icon fa fa-money" aria-hidden="true" /> Efectivo en caja <strong>Bs {turno.esperado}</strong></span>
      <span className="barra-turno-dato hidden-xs"><i className="ace-icon fa fa-qrcode" aria-hidden="true" /> QR <strong>Bs {turno.cuentaQr.esperado}</strong></span>
      <span className="barra-turno-acciones">
        <Tooltip texto="Ver ventas del turno">
          <button type="button" className="btn btn-minier btn-white btn-info" onClick={() => setVerMias(true)}>
            <i className="ace-icon fa fa-list" aria-hidden="true" /> Mis ventas
          </button>
        </Tooltip>
        <Tooltip texto="Imprimir ticket (sin cerrar)">
          <button type="button" className="btn btn-minier btn-white btn-success" onClick={() => setVerTicket(true)}>
            <i className="ace-icon fa fa-print" aria-hidden="true" /> Ticket de caja
          </button>
        </Tooltip>
        {onElegir ? <button type="button" className="btn btn-minier btn-white btn-primary" onClick={onElegir}>Mi caja</button> : <Tooltip texto="Cerrar la caja">
          <button type="button" className="btn btn-minier btn-white btn-danger" onClick={() => setCerrando(true)}>
            <i className="ace-icon fa fa-lock" aria-hidden="true" /> Cerrar caja
          </button>
        </Tooltip>}
      </span>
      {verMias && <MisVentasModal onCerrar={() => setVerMias(false)} />}
      {verTicket && <TicketCajaModal turno={turno} onCerrar={() => setVerTicket(false)} />}
      {cerrando && <CerrarCajaModal turno={turno} onCerrar={() => setCerrando(false)} onCerrada={(t) => { setCerrando(false); onCerrada(t); }} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cierre: el vendedor cuenta el efectivo y se guarda la diferencia (sobrante / faltante).
export function CerrarCajaModal({ turno, onCerrar, onCerrada, inicial }: { inicial?: { contado: string; observacion: string }; turno: TurnoCaja; onCerrar: () => void; onCerrada: (t: TurnoCaja) => void }) {
  const [contado, setContado] = useState(inicial?.contado ?? '');
  const [observacion, setObservacion] = useState(inicial?.observacion ?? '');
  const cerrar = useCerrarCaja();
  const contadoC = contado.trim() ? aCentavos(contado) : null;
  const esperadoC = aCentavos(turno.esperado) ?? 0;
  const diferencia = contadoC === null ? null : contadoC - esperadoC;
  const enviar = async () => {
    if (contadoC === null) return;
    if (diferencia !== 0 && !observacion.trim()
      && !(await notificar.confirmar('Hay diferencia', `La caja tiene un ${diferencia! > 0 ? 'sobrante' : 'faltante'} de Bs ${aMonto(Math.abs(diferencia!))}. ¿Cerrar igual?`, 'Sí, cerrar'))) return;
    try {
      onCerrada(await cerrar.mutateAsync({ contado: aMonto(contadoC), observacion: observacion.trim() }));
    } catch (e) {
      notificar.error(e);
    }
  };
  const q = turno.cuentaQr;
  const resultado =
    diferencia === null
      ? { clase: 'vacio', icono: 'hand-o-left', texto: 'Escribe cuánto contaste' }
      : diferencia === 0
        ? { clase: 'cuadra', icono: 'check-circle', texto: 'La caja cuadra' }
        : diferencia > 0
          ? { clase: 'sobra', icono: 'arrow-circle-up', texto: `Sobran Bs ${aMonto(diferencia)}` }
          : { clase: 'falta', icono: 'arrow-circle-down', texto: `Faltan Bs ${aMonto(-diferencia)}` };
  return (
    <Modal abierto tamano="md" icono="lock" titulo="Cerrar caja" onCerrar={onCerrar} ocupado={cerrar.isPending}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="btn btn-sm btn-danger" disabled={contadoC === null || cerrar.isPending} onClick={() => void enviar()}>
            <i className={`ace-icon fa ${cerrar.isPending ? 'fa-spinner fa-spin' : 'fa-lock'}`} aria-hidden="true" /> Cerrar caja
          </button>
        </>
      }>
      <form onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <p className="cierre-paso"><span className="cierre-paso-numero">1</span> Esto es lo que debería haber según el sistema</p>
        <div className="cierre-cuentas">
          <CuentaCierre icono="money" titulo="Efectivo" total={turno.esperado} pie="Debe haber en el cajón">
            <Movimiento texto="Fondo inicial" monto={turno.montoInicial} />
            <Movimiento texto={`Ventas en efectivo (${turno.ventas})`} monto={turno.efectivo} />
            {turno.otrosIngresos.cantidad > 0 && <Movimiento texto={`Otros ingresos (${turno.otrosIngresos.cantidad})`} monto={turno.otrosIngresos.total} />}
            {turno.gastos.cantidad > 0 && <Movimiento texto={`Gastos (${turno.gastos.cantidad})`} monto={turno.gastos.total} sale />}
            {Number(turno.compras.total) > 0 && <Movimiento texto="Compras" monto={turno.compras.total} sale />}
          </CuentaCierre>
          <CuentaCierre icono="qrcode" titulo="QR" total={q.esperado} pie="Debe haber en la cuenta QR">
            <Movimiento texto="Saldo al abrir" monto={q.inicial} />
            <Movimiento texto="Ventas por QR" monto={q.ventas} />
            {Number(q.otrosIngresos) > 0 && <Movimiento texto="Otros ingresos" monto={q.otrosIngresos} />}
            {Number(q.gastos) > 0 && <Movimiento texto="Gastos" monto={q.gastos} sale />}
            {Number(q.compras) > 0 && <Movimiento texto="Compras" monto={q.compras} sale />}
          </CuentaCierre>
        </div>
        <p className="fondo-total-caja">Total esperado (efectivo + QR) <strong>Bs {turno.esperadoTotal}</strong></p>
        <p className="cierre-nota-qr text-muted">
          <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> El QR es solo referencia: compáralo con la app del banco.
        </p>

        <p className="cierre-paso"><span className="cierre-paso-numero">2</span> Cuenta el efectivo del cajón (billetes y monedas, con el fondo)</p>
        <div className="cierre-conteo">
          <div className={`input-group input-group-lg cierre-contado${contado.trim() && contadoC === null ? ' has-error' : ''}`}>
            <span className="input-group-addon"><i className="ace-icon fa fa-money" aria-hidden="true" /> Bs</span>
            <InputMonto id="contadoCaja" className="form-control text-right" placeholder="0.00" autoFocus aria-label="Efectivo contado"
              value={contado} onChange={(e) => setContado(e.target.value)} />
          </div>
          <div className={`cierre-resultado cierre-${resultado.clase}`} aria-live="polite">
            <i className={`ace-icon fa fa-${resultado.icono}`} aria-hidden="true" /> {resultado.texto}
          </div>
        </div>

        <div className="form-group form-group-sm cierre-observacion">
          <label htmlFor="obsCaja">
            <i className="ace-icon fa fa-comment-o" aria-hidden="true" /> Observación {diferencia ? <span className="text-danger">(explica la diferencia)</span> : '(opcional)'}
          </label>
          <textarea id="obsCaja" className="form-control" rows={2} maxLength={300} value={observacion} onChange={(e) => setObservacion(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

/** Tarjeta del cierre (Efectivo o QR): sus movimientos y lo que debe haber. */
function CuentaCierre({ icono, titulo, total, pie, children }: { icono: string; titulo: string; total: string; pie: string; children: ReactNode }) {
  return (
    <section className="cuenta-cierre">
      <h6 className="cuenta-cierre-titulo"><i className={`ace-icon fa fa-${icono}`} aria-hidden="true" /> {titulo}</h6>
      <ul className="cuenta-cierre-lista">{children}</ul>
      <div className="cuenta-cierre-total">
        <span>{pie}</span>
        <strong>Bs {total}</strong>
      </div>
    </section>
  );
}

/** Línea de movimiento: + verde (entra) o − rojo (sale). */
function Movimiento({ texto, monto, sale }: { texto: string; monto: string; sale?: boolean }) {
  return (
    <li className={sale ? 'sale' : 'entra'}>
      <i className={`ace-icon fa fa-${sale ? 'minus' : 'plus'}-circle`} aria-hidden="true" />
      <span>{texto}</span>
      <strong>{sale ? '−' : '+'} {monto}</strong>
    </li>
  );
}

/**
 * Ticket de caja (80 mm). Caja abierta: estado actual, sin cerrarla. Cerrada: comprobante del cierre
 * (se muestra solo al cerrar y desde el arqueo).
 */
export function TicketCajaModal({ turno, onCerrar }: { turno: TurnoCaja; onCerrar: () => void }) {
  const titulo = `${turno.abierta ? 'Ticket de caja' : 'Cierre de caja'} · ${turno.usuario.nombre}`;
  return (
    <Modal abierto tamano="md" icono={turno.abierta ? 'print' : 'lock'} titulo={titulo} onCerrar={onCerrar}
      pie={<button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>}>
      {turno.abierta && (
        <p className="text-muted no-margin-top"><i className="ace-icon fa fa-info-circle blue" aria-hidden="true" /> La caja sigue abierta: el ticket muestra los datos de este momento.</p>
      )}
      <VisorPdf cargar={() => turnosApi.ticket(turno.id)} nombreArchivo={`caja_${turno.id}.pdf`} titulo={titulo} className="visor-ticket-caja" />
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Ventas del turno del vendedor, para revisar o reimprimir un ticket.
function MisVentasModal({ onCerrar }: { onCerrar: () => void }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['ventas', 'mias'], queryFn: ventasApi.mias });
  const [ticket, setTicket] = useState<number | null>(null);
  return (
    <Modal abierto tamano="md" icono="list" titulo={ticket ? `Ticket N° ${String(ticket).padStart(6, '0')}` : 'Mis ventas de este turno'} onCerrar={ticket ? () => setTicket(null) : onCerrar}
      pie={
        ticket
          ? <button type="button" className="btn btn-sm btn-default" onClick={() => setTicket(null)}><i className="ace-icon fa fa-arrow-left" aria-hidden="true" /> Volver</button>
          : <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>
      }>
      {ticket ? (
        <TicketVisor ventaId={ticket} />
      ) : isLoading ? (
        <p className="text-muted"><i className="ace-icon fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…</p>
      ) : error ? (
        <AlertaError error={error} compacta />
      ) : !data?.length ? (
        <p className="text-muted">Todavía no hiciste ventas en este turno.</p>
      ) : (
        <div className="table-responsive">
          <table className="table table-condensed table-striped">
            <thead><tr><th>N°</th><th>Hora</th><th className="hidden-xs">Cliente</th><th>Pago</th><th className="text-right">Total</th><th aria-label="Ticket" /></tr></thead>
            <tbody>
              {data.map((v) => (
                <tr key={v.id} className={v.anulada ? 'venta-anulada' : undefined}>
                  <td>{String(v.id).padStart(6, '0')}</td>
                  <td title={formatearFechaHora(v.fecha)}>{new Date(v.fecha).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="hidden-xs">{v.cliente}</td>
                  <td>{v.anulada ? <span className="label label-danger">Anulada</span> : v.metodoPago === 'efectivo' ? 'Efectivo' : v.metodoPago === 'qr' ? 'QR' : 'Mixto'}</td>
                  <td className="text-right">{v.total}</td>
                  <td className="text-center">
                    <Tooltip texto="Ver ticket">
                      <button type="button" className="btn-icono blue" aria-label={`Ticket de la venta ${v.id}`} onClick={() => setTicket(v.id)}>
                        <i className="ace-icon fa fa-print bigger-120" aria-hidden="true" />
                      </button>
                    </Tooltip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
