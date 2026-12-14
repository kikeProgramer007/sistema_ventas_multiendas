import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Campo } from '@/shared/components/Campo';
import { Modal } from '@/shared/components/Modal';
import { BotonesModal } from '@/shared/components/BotonesModal';
import { notificar } from '@/shared/utils/notificar';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { MOTIVOS_ANULAR_COMPRA } from '@/shared/utils/motivosAnulacion';
import { useAnularCompra } from './hooks';

const FORM_ID = 'form-anular-compra';

const anularSchema = z.object({
  tipo: z.enum(MOTIVOS_ANULAR_COMPRA, { error: 'Elige el motivo' }),
  descripcion: z.string().trim().min(5, 'Describe qué pasó (mínimo 5 caracteres)').max(150, 'Máximo 150 caracteres'),
});
type AnularForm = z.input<typeof anularSchema>;

// Anula una compra con motivo de la lista + descripción. El backend retira su stock.
export function AnularCompraModal({ compraId, onCerrar }: { compraId: number; onCerrar: () => void }) {
  const anular = useAnularCompra();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<AnularForm>({
    resolver: zodResolver(anularSchema),
    defaultValues: { tipo: '' as AnularForm['tipo'], descripcion: '' },
  });
  const numero = String(compraId).padStart(5, '0');

  const enviar = handleSubmit(async ({ tipo, descripcion }) => {
    try {
      await anular.mutateAsync({ id: compraId, tipo, descripcion });
      notificar.exito(`Compra N° ${numero} anulada. Su stock fue retirado.`);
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
      titulo="Anular compra"
      ocupado={anular.isPending}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={anular.isPending} onCancelar={onCerrar} textoGuardar="Anular compra" />}
    >
      <div className="alert alert-warning alerta-compacta">
        <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> Se anulará la compra <strong>N° {numero}</strong> y su
        mercadería saldrá del inventario. No se puede deshacer.
      </div>
      <form id={FORM_ID} onSubmit={enviar} noValidate className="espacio-arriba">
        <Campo id="tipo-anulacion-compra" etiqueta="Motivo" error={errors.tipo?.message}>
          <select id="tipo-anulacion-compra" className="form-control" autoFocus {...register('tipo')}>
            <option value="">Selecciona el motivo…</option>
            {MOTIVOS_ANULAR_COMPRA.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Campo>
        <Campo id="descripcion-anulacion-compra" etiqueta="Descripción" error={errors.descripcion?.message}>
          <textarea
            id="descripcion-anulacion-compra"
            className="form-control"
            rows={2}
            maxLength={150}
            placeholder="Ej: la factura 1234 se cargó dos veces"
            {...register('descripcion')}
          />
        </Campo>
      </form>
    </Modal>
  );
}
