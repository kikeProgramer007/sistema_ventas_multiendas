import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/shared/components/Modal';
import { AlertaError } from '@/shared/components/AlertaError';
import { LineasEsqueleto } from '@/shared/components/Cargando';
import { cajaApi, type CajaArqueo, type TipoDetalleArqueo } from './api';

const ICONO: Record<TipoDetalleArqueo, string> = {
  ventas: 'shopping-cart',
  anuladas: 'ban',
  productos: 'medkit',
  servicios: 'stethoscope',
  gastos: 'credit-card',
  ingresos: 'plus-circle',
  compras: 'truck',
};

/** Lista que hay detrás de un monto del arqueo. Solo consulta: no se edita ni se anula desde aquí. */
interface Props {
  tipo: TipoDetalleArqueo;
  fecha: string;
  usuarioId: number | null;
  caja: CajaArqueo;
  onCerrar: () => void;
}

export function DetalleArqueoModal({ tipo, fecha, usuarioId, caja, onCerrar }: Props) {
  // Bajo ['ventas', ...]: se actualiza si se vende o se anula mientras está abierto.
  const consulta = useQuery({
    queryKey: ['ventas', 'arqueo-detalle', fecha, usuarioId, caja, tipo],
    queryFn: () => cajaApi.detalle(fecha, usuarioId, caja, tipo),
  });
  const d = consulta.data;
  return (
    <Modal abierto tamano="lg" icono={ICONO[tipo]} titulo={d?.titulo ?? 'Detalle'} onCerrar={onCerrar}
      pie={<button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>}>
      {consulta.isError ? (
        <AlertaError error={consulta.error} />
      ) : !d ? (
        <LineasEsqueleto lineas={6} />
      ) : d.filas.length === 0 ? (
        <p className="text-muted">No hay movimientos.</p>
      ) : (
        <div className="table-responsive">
          <table className="table table-condensed table-striped table-bordered tabla-detalle-arqueo">
            <thead>
              <tr>{d.columnas.map((c) => <th key={c.titulo} className={c.derecha ? 'text-right' : undefined}>{c.titulo}</th>)}</tr>
            </thead>
            <tbody>
              {d.filas.map((fila, i) => (
                <tr key={i}>{fila.map((celda, j) => <td key={j} className={d.columnas[j]?.derecha ? 'text-right' : undefined}>{celda}</td>)}</tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="fila-total">
                <td colSpan={d.columnas.length - 1} className="text-right">Total ({d.filas.length})</td>
                <td className="text-right">Bs {d.total}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Modal>
  );
}
