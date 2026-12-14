import { useState } from 'react';
import { Modal } from '@/shared/components/Modal';
import { ControlCantidad } from '@/shared/components/ControlCantidad';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { notificar } from '@/shared/utils/notificar';
import { useAjustarStock, useVistaAjuste } from '../productos/hooks';
import { formatearFecha } from '../productos/fechas';
import type { Producto } from '../productos/types';
import { esRepuestos } from '@/features/tienda/perfil';

const OTRO = 'Otro';
// Motivos rápidos según el caso; "Otro" pide escribirlo.
const MOTIVOS_FALTAN = ['Se rompió o dañó', 'Vencido retirado', 'Se perdió', 'Error en el conteo', OTRO];
const MOTIVOS_SOBRAN = ['Error en el conteo', 'Producto encontrado', OTRO];
const MINIMO_OTRO = 5;

const unidades = (n: number) => `${n} ${n === 1 ? 'unidad' : 'unidades'}`;

/**
 * Contar stock (corrección por conteo físico): el contador arranca en lo que dice el sistema y el usuario
 * lo sube o baja hasta lo que contó en el estante. Se ve la diferencia, se elige el motivo y, antes de guardar,
 * qué lotes cambian. No es para mercadería nueva: esa entra con Nueva compra.
 */
export function AjusteStockModal({ producto, onCerrar }: { producto: Producto; onCerrar: () => void }) {
  const ajustar = useAjustarStock(producto.id);
  const sistema = producto.existencia;
  const [contadas, setContadas] = useState<number | ''>(sistema);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [otro, setOtro] = useState('');
  const [intento, setIntento] = useState(false);

  const diferencia = contadas === '' ? 0 : contadas - sistema;
  const motivos = diferencia < 0 ? MOTIVOS_FALTAN : MOTIVOS_SOBRAN;
  // Si cambia de "faltan" a "sobran", el motivo elegido puede dejar de aplicar.
  const motivoElegido = motivo && motivos.includes(motivo) ? motivo : null;
  const textoMotivo = motivoElegido === OTRO ? otro.trim() : (motivoElegido ?? '');
  const errorMotivo = !motivoElegido
    ? 'Elige por qué hay diferencia.'
    : motivoElegido === OTRO && textoMotivo.length < MINIMO_OTRO
      ? `Escribe el motivo (mínimo ${MINIMO_OTRO} letras).`
      : null;

  const diferenciaVista = useDebounce(diferencia, 300);
  const vista = useVistaAjuste(producto.id, diferenciaVista);
  const vistaAlDia = diferencia !== 0 && diferenciaVista === diferencia && !vista.isPlaceholderData && vista.data;

  const guardar = async () => {
    setIntento(true);
    if (contadas === '' || diferencia === 0 || errorMotivo) return;
    try {
      await ajustar.mutateAsync({ cantidad: diferencia, motivo: textoMotivo });
      notificar.exito(`Stock corregido: ahora hay ${unidades(contadas)}`);
      onCerrar();
    } catch (error) {
      notificar.error(error);
    }
  };

  const estado = diferencia < 0 ? 'faltan' : diferencia > 0 ? 'sobran' : 'cuadra';
  const textoBoton =
    diferencia < 0 ? `Dar de baja ${unidades(-diferencia)}` : diferencia > 0 ? `Agregar ${unidades(diferencia)}` : 'Todo cuadra';

  return (
    <Modal abierto tamano="md" icono="check-square-o" titulo="Contar stock" ocupado={ajustar.isPending} onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar} disabled={ajustar.isPending}>Cancelar</button>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => void guardar()}
            disabled={ajustar.isPending || diferencia === 0 || Boolean(vistaAlDia && vistaAlDia.error)}>
            <i className={`ace-icon fa ${diferencia === 0 ? 'fa-check' : diferencia < 0 ? 'fa-minus-circle' : 'fa-plus-circle'}`} aria-hidden="true" /> {textoBoton}
          </button>
        </>
      }>
      <div className="conteo-stock">
        <p className="conteo-producto">{producto.descripcion}</p>
        <label htmlFor="conteo-contadas" className="conteo-pregunta">¿Cuántas unidades hay en el estante?</label>
        <div className="conteo-control">
          <ControlCantidad id="conteo-contadas" etiqueta={`Unidades contadas de ${producto.descripcion}`} variante="spinner"
            valor={contadas} onCambiar={setContadas} min={0} autoFocus />
        </div>

        <div className="conteo-resumen">
          <div className="conteo-caja">
            <span className="conteo-etiqueta">En el sistema</span>
            <span className="conteo-numero">{sistema}</span>
          </div>
          <div className="conteo-caja">
            <span className="conteo-etiqueta">Contaste</span>
            <span className="conteo-numero">{contadas === '' ? '—' : contadas}</span>
          </div>
          <div className={`conteo-caja conteo-${estado}`}>
            <span className="conteo-etiqueta">{estado === 'faltan' ? 'Faltan' : estado === 'sobran' ? 'Sobran' : 'Diferencia'}</span>
            <span className="conteo-numero">{Math.abs(diferencia)}</span>
          </div>
        </div>

        {diferencia === 0 ? (
          <p className="text-muted conteo-ayuda">
            Si lo que contaste coincide con el sistema, no hay nada que corregir. Si llegó mercadería nueva, usa <strong>Nueva compra</strong>.
          </p>
        ) : (
          <>
            <p className="conteo-subtitulo">¿Por qué?</p>
            <div className="conteo-motivos" role="group" aria-label="Motivo de la diferencia">
              {motivos.map((m) => (
                <button key={m} type="button" aria-pressed={motivoElegido === m}
                  className={`btn btn-sm ${motivoElegido === m ? 'btn-primary' : 'btn-white btn-default'}`}
                  onClick={() => setMotivo(m)}>
                  {m === OTRO ? 'Otro…' : m}
                </button>
              ))}
            </div>
            {motivoElegido === OTRO && (
              <input className="form-control conteo-otro" maxLength={200} autoFocus aria-label="Escribe el motivo"
                placeholder={esRepuestos() ? 'Ejemplo: unidad dañada en el estante' : 'Ejemplo: muestra entregada al médico'} value={otro} onChange={(e) => setOtro(e.target.value)} />
            )}
            {intento && errorMotivo && <p className="help-block red conteo-error">{errorMotivo}</p>}

            <p className="conteo-subtitulo">Lotes que cambian</p>
            {!vistaAlDia ? (
              <p className="text-muted conteo-ayuda"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Calculando…</p>
            ) : vistaAlDia.error ? (
              <div className="alert alert-danger conteo-ayuda">{vistaAlDia.error}</div>
            ) : (
              <table className="table table-condensed table-bordered conteo-lotes">
                <thead>
                  <tr><th>Lote</th><th>Vence</th><th className="text-center">Antes</th><th className="text-center">Después</th></tr>
                </thead>
                <tbody>
                  {vistaAlDia.lotes.map((l) => (
                    <tr key={l.id}>
                      <td>{l.numero || (l.antes === 0 ? 'Nuevo' : 'Sin número')}</td>
                      <td>
                        {l.vencimiento ? formatearFecha(l.vencimiento) : 'Sin vencimiento'}
                        {l.vencido && <span className="label label-sm label-danger conteo-vencido">Vencido</span>}
                      </td>
                      <td className="text-center">{l.antes}</td>
                      <td className="text-center"><strong>{l.despues}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
