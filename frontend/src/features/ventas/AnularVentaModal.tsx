import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Campo } from '@/shared/components/Campo';
import { Modal } from '@/shared/components/Modal';
import { BotonesModal } from '@/shared/components/BotonesModal';
import { notificar } from '@/shared/utils/notificar';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { MOTIVOS_ANULAR_VENTA } from '@/shared/utils/motivosAnulacion';
import { useAnularVenta } from './hooks';
import type { VentaRegistrada } from './types';

const FORM_ID = 'form-anular-venta';

const anularSchema = z.object({
  tipo: z.enum(MOTIVOS_ANULAR_VENTA, { error: 'Elige el motivo' }),
  descripcion: z.string().trim().min(5, 'Describe qué pasó (mínimo 5 caracteres)').max(150, 'Máximo 150 caracteres'),
  devolverStock: z.enum(['si', 'no']),
});
type AnularForm = z.input<typeof anularSchema>;

// Confirma la anulación con un motivo de la lista + descripción. El administrador decide si
// los productos vuelven al inventario (buen estado) o no (dañados, abiertos).
export function AnularVentaModal({ venta, onCerrar }: { venta: VentaRegistrada; onCerrar: () => void }) {
  const anular = useAnularVenta();
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<AnularForm>({
    resolver: zodResolver(anularSchema),
    defaultValues: { tipo: '' as AnularForm['tipo'], descripcion: '', devolverStock: 'si' },
  });

  const unidades = venta.detalles.filter((d) => d.tipo === 'producto').reduce((suma, d) => suma + d.cantidad, 0);
  const devolver = useWatch({ control, name: 'devolverStock' }) === 'si';
  const numero = String(venta.id).padStart(6, '0');

  const enviar = handleSubmit(async ({ tipo, descripcion, devolverStock }) => {
    try {
      await anular.mutateAsync({ id: venta.id, tipo, descripcion, devolverStock: devolverStock === 'si' });
      notificar.exito(
        devolverStock === 'si' || unidades === 0
          ? `Venta N° ${numero} anulada.${unidades ? ' Los productos volvieron al inventario.' : ''}`
          : `Venta N° ${numero} anulada. Los productos NO volvieron al inventario.`,
      );
      onCerrar();
    } catch (error) {
      if (!marcarErroresDeCampos(error, setError, ['tipo', 'descripcion'])) notificar.error(error);
    }
  });

  return (
    <Modal
      abierto
      tamano="sm"
      icono="ban"
      titulo="Anular venta"
      ocupado={anular.isPending}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={anular.isPending} onCancelar={onCerrar} textoGuardar="Anular venta" />}
    >
      <div className="alert alert-warning alerta-compacta">
        <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> Se anulará la venta <strong>N° {numero}</strong> de{' '}
        <strong>Bs {venta.total}</strong>. No se puede deshacer.
      </div>
      <form id={FORM_ID} onSubmit={enviar} noValidate className="espacio-arriba">
        <Campo id="tipo-anulacion" etiqueta="Motivo" error={errors.tipo?.message}>
          <select id="tipo-anulacion" className="form-control" autoFocus {...register('tipo')}>
            <option value="">Selecciona el motivo…</option>
            {MOTIVOS_ANULAR_VENTA.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Campo>
        <Campo id="descripcion-anulacion" etiqueta="Descripción" error={errors.descripcion?.message}>
          <textarea
            id="descripcion-anulacion"
            className="form-control"
            rows={2}
            maxLength={150}
            placeholder="Ej: el cliente devolvió el producto sin usar"
            {...register('descripcion')}
          />
        </Campo>
        {unidades > 0 && (
          <div className="form-group form-group-sm">
            <label>
              ¿Los productos ({unidades} {unidades === 1 ? 'unidad' : 'unidades'}) vuelven al inventario?
            </label>
            <div className="radio">
              <label>
                <input type="radio" className="ace" value="si" {...register('devolverStock')} />
                <span className="lbl"> Sí, están en buen estado (vuelven al stock)</span>
              </label>
            </div>
            <div className="radio">
              <label>
                <input type="radio" className="ace" value="no" {...register('devolverStock')} />
                <span className="lbl"> No, están dañados o abiertos</span>
              </label>
            </div>
            {!devolver && (
              <span className="help-block">El stock no cambia. Si luego quieres reingresar algo, hazlo con un ajuste de stock.</span>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
