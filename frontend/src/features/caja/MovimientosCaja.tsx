import { aCentavos } from '@/features/ventas/dinero';
import { useId, useState } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { AlertaError } from '@/shared/components/AlertaError';
import { CampoFiltro } from '@/shared/components/BarraFiltros';
import { SelectBuscador } from '@/shared/components/SelectBuscador';
import type { Periodo } from '@/shared/utils/periodos';
import { formatearFechaHoraCorta } from '@/features/ventas/fechas';
import { AbrirCajaModal } from './TurnoCaja';
import type { useTurnoActual, TurnoCaja } from './turnos';
import { useAuth } from '@/features/auth/AuthContext';

export const nombreCaja = (id: number | null) => id ? `Caja N.º ${String(id).padStart(5, '0')}` : 'Fuera de caja';

type OpcionCaja = Pick<TurnoCaja, 'id' | 'abiertaEn' | 'cerradaEn'> & { usuario: { nombre: string } };

export function FiltroCaja({ periodo, valor, cambiar }: { periodo: Periodo; valor: number | null; cambiar: (id: number | null) => void }) {
  const turnos = useQuery({
    queryKey: ['ventas', 'turno', 'opciones', periodo],
    queryFn: () => http<OpcionCaja[]>('/caja/turnos/opciones', { query: { desde: periodo.desde || undefined, hasta: periodo.hasta || undefined } }),
  });
  return (
    <CampoFiltro etiqueta="Caja" id="f-caja" ancho="lg">
      <SelectBuscador id="f-caja" valor={valor ?? -1} onCambiar={(id) => cambiar(id === -1 ? null : id)}
        cargando={turnos.isLoading} opciones={[
          { id: -1, texto: 'Todas' },
          { id: 0, texto: 'Fuera de caja' },
          ...(turnos.data ?? []).map((t) => ({
            id: t.id, texto: 'N.º ' + String(t.id).padStart(5, '0'),
            detalle: t.usuario.nombre + ' · ' + formatearFechaHoraCorta(t.abiertaEn) + (t.cerradaEn ? ' (cerrada)' : ' (abierta)'),
          })),
        ]} />
      {turnos.isError && <small className="red">No se pudieron cargar las cajas.</small>}
    </CampoFiltro>
  );
}

export function TurnoMovimiento({ caja }: { caja: TurnoCaja }) {
  return (
    <div className="alert alert-success alerta-compacta">
      <i className="ace-icon fa fa-unlock" aria-hidden="true" /> <strong>{nombreCaja(caja.id)} abierta</strong>
      {' · '}{caja.usuario.nombre} · Apertura {formatearFechaHoraCorta(caja.abiertaEn)}
      {' · '}Efectivo esperado <strong>Bs {caja.esperado}</strong>
    </div>
  );
}

export function SinTurno({ turno, solicitarApertura = false }: { turno: ReturnType<typeof useTurnoActual>; solicitarApertura?: boolean }) {
  const [abrir, setAbrir] = useState(solicitarApertura);
  const { puede } = useAuth();
  if (!puede('nueva_venta')) return <div className="alert alert-info">Pide al administrador el permiso de Nueva venta para abrir tu caja.</div>;
  if (turno.isError) return <AlertaError error={turno.error} onReintentar={() => void turno.refetch()} />;
  if (turno.isPending) return <p role="status">Consultando tu caja…</p>;
  return (
    <div className="alert alert-info">
      <i className="ace-icon fa fa-lock" aria-hidden="true" /> <strong>Tu caja está cerrada.</strong>{' '}
      Ábrela para registrar y consultar los movimientos de tu turno.{' '}
      <button type="button" className="btn btn-sm btn-primary" onClick={() => setAbrir(true)}>Abrir caja</button>
      {abrir && <AbrirCajaModal onCerrar={() => setAbrir(false)} />}
    </div>
  );
}

export function saldoMovimiento(caja: TurnoCaja | null | undefined, monto: string, metodo: string, qr: string, gasto: boolean) {
  const actual = Math.round(Number(caja?.esperado ?? 0) * 100);
  const total = aCentavos(monto) ?? 0;
  const parteQr = metodo === 'mixto' ? aCentavos(qr) ?? 0 : 0;
  const valido = total > 0 && (metodo !== 'mixto' || (parteQr > 0 && parteQr < total));
  const efectivo = valido && metodo !== 'qr' ? total - parteQr : 0;
  const final = actual + (gasto ? -efectivo : efectivo);
  return { actual, efectivo, final, insuficiente: gasto && efectivo > 0 && final < 0 };
}

const METODOS = [
  { id: 'qr', texto: 'QR', icono: 'qrcode' },
  { id: 'efectivo', texto: 'Efectivo', icono: 'money' },
  { id: 'mixto', texto: 'Mixto', icono: 'exchange' },
] as const;

export function FormaPagoMovimiento({ campo, cajaAbierta }: {
  campo: UseFormRegisterReturn<'metodo'>;
  cajaAbierta: boolean;
}) {
  const etiqueta = useId();
  return (
    <>
      <span className="cobro-etiqueta" id={etiqueta}>Forma de pago</span>
      <div className="metodos-cobro" role="radiogroup" aria-labelledby={etiqueta}>
        {METODOS.map(({ id, texto, icono }) => (
          <label key={id} className="metodo-movimiento">
            <input type="radio" disabled={!cajaAbierta && id !== 'qr'} value={id} {...campo} />
            <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" />
            {texto}
          </label>
        ))}
      </div>
    </>
  );
}
