import { formatearFecha, hoyISO } from '../productos/fechas';
import type { EstadoVencimiento } from '../productos/types';

/** Días entre hoy y la fecha "aaaa-mm-dd" (negativo = ya pasó). */
function diasHasta(fecha: string): number {
  const dia = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Math.round((dia(fecha) - dia(hoyISO())) / 86_400_000);
}

function aviso(fecha: string, estado: EstadoVencimiento): string | null {
  const dias = diasHasta(fecha);
  if (estado === 'vencido') return dias === -1 ? 'venció ayer' : dias < 0 ? `venció hace ${-dias} días` : 'vencido';
  if (estado === 'por_vencer') return dias === 0 ? 'vence hoy' : dias === 1 ? 'vence mañana' : `en ${dias} días`;
  return null;
}

/**
 * Fecha de vencimiento con su color (rojo vencido, naranja por vencer) y un aviso corto
 * ("en 20 días", "venció hace 3 días"). null = no controla vencimiento.
 */
export function Vencimiento({ fecha, estado, enLinea }: { fecha: string | null; estado: EstadoVencimiento; enLinea?: boolean }) {
  if (!fecha) return <span className="text-muted" title="No controla vencimiento">—</span>;
  const texto = aviso(fecha, estado);
  const Contenedor = enLinea ? 'span' : 'small';
  return (
    <span className={`vencimiento vencimiento-${estado}`}>
      {estado !== 'ok' && <i className={`ace-icon fa ${estado === 'vencido' ? 'fa-times-circle' : 'fa-clock-o'}`} aria-hidden="true" />}
      {formatearFecha(fecha)}
      {texto && <Contenedor className="vencimiento-aviso">{enLinea ? ` · ${texto}` : texto}</Contenedor>}
    </span>
  );
}
