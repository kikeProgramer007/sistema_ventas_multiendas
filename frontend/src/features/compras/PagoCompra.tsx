import { InputMonto } from '@/shared/components/InputMonto';
import type { TurnoCaja } from '@/features/caja/turnos';
import type { MetodoPagoCompra, PagoCompraDatos } from './types';

const METODOS: { id: MetodoPagoCompra; texto: string; icono: string }[] = [
  { id: 'efectivo', texto: 'Efectivo', icono: 'money' },
  { id: 'qr', texto: 'QR', icono: 'qrcode' },
  { id: 'mixto', texto: 'Mixto', icono: 'exchange' },
];

const aCentavos = (v: string) => Math.round(Number(v || 0) * 100);
const aMonto = (c: number) => (c / 100).toFixed(2);
const MONTO = /^\d{1,8}(\.\d{1,2})?$/;

/**
 * Reparte el total de la compra: en mixto se escribe lo pagado por QR y el resto es efectivo (igual que en la venta).
 * Devuelve el error si el monto no sirve.
 */
export function repartirPagoCompra(metodo: MetodoPagoCompra, montoQr: string, total: number) {
  if (metodo === 'efectivo') return { efectivo: total, qr: 0, error: null };
  if (metodo === 'qr') return { efectivo: 0, qr: total, error: null };
  const texto = montoQr.trim();
  if (!MONTO.test(texto)) return { efectivo: 0, qr: 0, error: 'Escribe cuánto se pagó por QR' };
  const qr = aCentavos(texto);
  if (qr <= 0 || qr >= total) return { efectivo: 0, qr: 0, error: `Por QR debe ser más de 0 y menos del total (Bs ${aMonto(total)})` };
  return { efectivo: total - qr, qr, error: null };
}

interface Props {
  metodo: MetodoPagoCompra;
  onCambiarMetodo: (m: MetodoPagoCompra) => void;
  montoQr: string;
  onCambiarQr: (texto: string) => void;
  total: number;
  /** Configuración > Control de caja: el efectivo sale de la caja. */
  descuentaCaja: boolean;
  /** Caja abierta de quien registra (null = cerrada). */
  turno: TurnoCaja | null | undefined;
  intentado: boolean;
}

const TEXTO_METODO: Record<MetodoPagoCompra, string> = { efectivo: 'Efectivo', qr: 'QR', mixto: 'Mixto' };

/** "Efectivo", "QR" o "Mixto (efectivo 2.00 + QR 3.00)"; con ícono si el efectivo salió de la caja. */
export function TextoPagoCompra({ pago, detallado }: { pago: PagoCompraDatos; detallado?: boolean }) {
  return (
    <span className="texto-pago-compra">
      {TEXTO_METODO[pago.metodo]}
      {detallado && pago.metodo === 'mixto' && <span className="text-muted"> (efectivo {pago.efectivo} + QR {pago.qr})</span>}
      {pago.deCaja && (
        <span className="label label-sm label-warning arrowed-in-right pago-de-caja" title={`Bs ${pago.efectivo} salieron de la caja`}>
          de caja
        </span>
      )}
    </span>
  );
}

/** Forma de pago de la compra (Efectivo, QR o Mixto) y, si corresponde, de qué caja sale el efectivo. */
export function PagoCompra({ metodo, onCambiarMetodo, montoQr, onCambiarQr, total, descuentaCaja, turno, intentado }: Props) {
  const reparto = repartirPagoCompra(metodo, montoQr, total);
  const usaEfectivo = metodo !== 'qr';
  const mostrarError = reparto.error && (intentado || montoQr.trim() !== '');

  return (
    <div className="pago-compra">
      <div className="btn-group btn-group-sm btn-group-justified metodo-pago" role="group" aria-label="Forma de pago de la compra">
        {METODOS.map((m) => (
          <div className="btn-group" key={m.id} role="group">
            <button type="button" className={`btn ${metodo === m.id ? 'btn-primary' : 'btn-default'}`} aria-pressed={metodo === m.id} onClick={() => onCambiarMetodo(m.id)}>
              <i className={`ace-icon fa fa-${m.icono}`} aria-hidden="true" /> {m.texto}
            </button>
          </div>
        ))}
      </div>

      {metodo === 'mixto' && (
        <div className={`pago-compra-mixto${mostrarError ? ' has-error' : ''}`}>
          <div className="pago-compra-montos">
            <div className="input-group input-group-sm">
              <span className="input-group-addon"><i className="ace-icon fa fa-qrcode" aria-hidden="true" /> QR</span>
              <InputMonto id="compra-monto-qr" className="form-control text-right" placeholder="0.00" aria-label="Monto pagado por QR"
                value={montoQr} onChange={(e) => onCambiarQr(e.target.value)} autoFocus />
            </div>
            <div className="input-group input-group-sm">
              <span className="input-group-addon"><i className="ace-icon fa fa-money" aria-hidden="true" /> Efectivo</span>
              {/* Se calcula solo: total − QR */}
              <input className="form-control text-right pago-compra-calculado" readOnly tabIndex={-1} aria-label="Monto en efectivo (se calcula solo)"
                value={reparto.error ? '' : aMonto(reparto.efectivo)} placeholder="0.00" />
            </div>
          </div>
          {mostrarError ? (
            <small className="help-block">{reparto.error}</small>
          ) : (
            <small className="help-block">Escribe lo pagado por QR; el efectivo se calcula solo.</small>
          )}
        </div>
      )}

      {descuentaCaja && usaEfectivo && (
        turno ? (
          <small className="help-block pago-compra-caja">
            <i className="ace-icon fa fa-inbox" aria-hidden="true" /> El efectivo sale de tu caja (hay Bs {turno.esperado}).
          </small>
        ) : (
          <small className="help-block pago-compra-caja red">
            <i className="ace-icon fa fa-lock" aria-hidden="true" /> Abre tu caja para pagar en efectivo, o elige QR.
          </small>
        )
      )}
    </div>
  );
}
