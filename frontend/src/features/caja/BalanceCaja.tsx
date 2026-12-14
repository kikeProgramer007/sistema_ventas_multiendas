import { useConfiguracion } from '@/features/configuracion/hooks';
import { aMonto } from '@/features/ventas/dinero';
import type { Arqueo } from './api';

const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-BO', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).replace(',', '');

function Fila({ texto, valor, tipo = '' }: {
  texto: string;
  valor: string | number;
  tipo?: 'dato' | 'total' | 'subtotal' | 'detalle' | '';
}) {
  return (
    <div className={tipo ? `ticket-fila ticket-${tipo}` : 'ticket-fila'}>
      <span>{texto}</span><span>{valor}</span>
    </div>
  );
}

function Movimiento({ texto, importes, desglose = true }: {
  texto: string;
  importes: { total: string; efectivo: string; qr: string };
  desglose?: boolean;
}) {
  return (
    <>
      <Fila texto={texto} valor={importes.total} />
      {desglose && <>
        <Fila texto="Efectivo" valor={importes.efectivo} tipo="detalle" />
        <Fila texto="QR" valor={importes.qr} tipo="detalle" />
      </>}
    </>
  );
}

interface Props {
  arqueo: Arqueo;
  contado: string | null;
  diferencia: number | null;
  observacion: string;
}

export function BalanceCaja({ arqueo, contado, diferencia, observacion }: Props) {
  const farmacia = useConfiguracion().data;
  const { caja, resumen: { ingresos, egresos, saldo } } = arqueo;
  const totalContado = contado === null ? '—' : aMonto(Math.round(Number(contado) * 100) + Math.round(Number(saldo.cuentas) * 100));
  const vendedor = arqueo.porVendedor.find((v) => v.id === arqueo.usuarioId);
  return (
    <aside className="arqueo-balance" aria-label="Vista previa del ticket">
      <h3><i className="fa fa-file-text-o" aria-hidden="true" /> Vista previa del ticket <span>80 mm</span></h3>
      <div className="papel-arqueo">
        <header>
          <strong>{farmacia?.nombre || 'Farmacia'}</strong>
          <strong>{!caja ? 'Arqueo diario' : caja.id ? 'Cierre de caja' : 'Sin caja'}</strong>
          {!!caja?.id && <div>Caja N.º {String(caja.id).padStart(5, '0')}</div>}
        </header>
        <h4>Información</h4>
        {caja?.id ? (
          <>
            <Fila tipo="dato" texto="Responsable" valor={caja.usuario.nombre.toUpperCase()} />
            <Fila tipo="dato" texto="Estado" valor={caja.cerradaEn ? 'CERRADA' : 'ABIERTA'} />
            <Fila tipo="dato" texto="Apertura" valor={caja.abiertaEn ? fechaHora(caja.abiertaEn) : '—'} />
            <Fila tipo="dato" texto="Cierre" valor={caja.cerradaEn ? fechaHora(caja.cerradaEn) : '—'} />
            <Fila tipo="dato" texto="Último ticket" valor={caja.ultimoTicket ? String(caja.ultimoTicket).padStart(6, '0') : '—'} />
          </>
        ) : (
          <>
            <Fila tipo="dato" texto="Fecha" valor={arqueo.fecha.split('-').reverse().join('/')} />
            <Fila tipo="dato" texto="Vendedor" valor={caja?.usuario.nombre ?? vendedor?.nombre ?? (arqueo.usuarioId ? '#' + arqueo.usuarioId : 'Todos')} />
            <Fila tipo="dato" texto="Cajas" valor={ingresos.fondo.cajas} />
          </>
        )}
        <Fila tipo="dato" texto="Cantidad de ventas" valor={arqueo.ventas} />
        <h4>Movimientos en <span style={{ textTransform: 'none' }}>Bs</span></h4>
        <strong>INGRESOS</strong>
        <Movimiento texto="Fondo inicial" importes={ingresos.fondo} />
        <Movimiento texto="Ventas" importes={ingresos.ventas} />
        <Movimiento texto="Otros ingresos" importes={ingresos.otros} desglose={Number(ingresos.otros.total) > 0} />
        <Fila texto="Descuentos de referencia" valor={ingresos.descuentos} />
        <Fila texto="Total ingresos" valor={ingresos.total} tipo="subtotal" />
        <strong>EGRESOS</strong>
        <Movimiento texto="Gastos" importes={egresos.gastos} />
        <Movimiento texto="Compras" importes={egresos.compras} desglose={egresos.compras.cantidad > 0} />
        <Fila texto="Total egresos" valor={egresos.total} tipo="subtotal" />
        <Fila texto="Saldo neto" valor={saldo.total} tipo="total" />
        <Fila texto="Efectivo" valor={saldo.efectivo} tipo="detalle" />
        <Fila texto="QR" valor={saldo.cuentas} tipo="detalle" />
        {arqueo.anuladas.cantidad > 0 && <Fila texto={`Anuladas sin sumar: ${arqueo.anuladas.cantidad}`} valor={arqueo.anuladas.total} />}
        <h4>Cuadre de caja</h4>
        {caja?.id ? (
          <div className="ticket-cuadre">
            <span /><b>ESPERADO</b><b>CONTADO</b>
            <span>Efectivo</span><span>{saldo.efectivo}</span><span>{contado ?? '—'}</span>
            <span>QR</span><span>{saldo.cuentas}</span><span>{saldo.cuentas}</span>
            <b>TOTAL</b><b className="suma">{saldo.total}</b><b className="suma">{totalContado}</b>
            <div className="ticket-fila"><b>DIFERENCIA</b><b>{diferencia === null ? '—' : aMonto(diferencia)}</b></div>
          </div>
        ) : (
          <>
            <Fila texto="Total esperado" valor={saldo.total} />
            <Fila texto="Efectivo esperado" valor={saldo.efectivo} />
            <Fila texto="Saldo QR" valor={saldo.cuentas} />
          </>
        )}
        {observacion.trim() && <p>Observación: {observacion.trim()}</p>}
        {!!caja?.id && diferencia !== null && (
          <div className="ticket-resultado">{diferencia === 0 ? 'La caja cuadra' : diferencia > 0 ? 'Sobrante' : 'Faltante'}</div>
        )}
        {!!caja?.id && <footer>Firma del cajero</footer>}
      </div>
    </aside>
  );
}
