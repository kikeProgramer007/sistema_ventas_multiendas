import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Campo } from '@/shared/components/Campo';
import { Modal } from '@/shared/components/Modal';
import { BotonesModal } from '@/shared/components/BotonesModal';
import { notificar } from '@/shared/utils/notificar';
import { useRestablecerClave } from './hooks';
import { claveFormSchema, type ClaveForm } from './schema';
import type { Usuario } from './types';

const FORM_ID = 'form-restablecer-clave';

// El administrador asigna una contraseña nueva a otro usuario (ej: la olvidó).
export function ClaveModal({ usuario, onCerrar }: { usuario: Usuario; onCerrar: () => void }) {
  const restablecer = useRestablecerClave();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ClaveForm>({ resolver: zodResolver(claveFormSchema), defaultValues: { clave: '', confirmar: '' } });

  const enviar = handleSubmit(async ({ clave }) => {
    try {
      await restablecer.mutateAsync({ id: usuario.id, clave });
      notificar.exito(`Contraseña de ${usuario.nombre} actualizada`);
      onCerrar();
    } catch (error) {
      notificar.error(error);
    }
  });

  return (
    <Modal
      abierto
      tamano="sm"
      icono="key"
      titulo="Restablecer contraseña"
      ocupado={restablecer.isPending}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={restablecer.isPending} onCancelar={onCerrar} textoGuardar="Cambiar" />}
    >
      <p className="text-muted">
        Nueva contraseña para <strong>{usuario.nombre}</strong> (@{usuario.usuario}). Compártela con la persona de forma segura.
      </p>
      <form id={FORM_ID} onSubmit={enviar} noValidate>
        <Campo id="nueva-clave" etiqueta="Nueva contraseña" error={errors.clave?.message}>
          <input id="nueva-clave" type="password" className="form-control" autoComplete="new-password" {...register('clave')} />
        </Campo>
        <Campo id="nueva-clave-2" etiqueta="Repetir contraseña" error={errors.confirmar?.message}>
          <input id="nueva-clave-2" type="password" className="form-control" autoComplete="new-password" {...register('confirmar')} />
        </Campo>
      </form>
    </Modal>
  );
}
