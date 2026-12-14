import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Campo } from '@/shared/components/Campo';
import { Modal } from '@/shared/components/Modal';
import { BotonesModal } from '@/shared/components/BotonesModal';
import { notificar } from '@/shared/utils/notificar';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { useGuardarCliente } from './hooks';
import { CAMPOS_CLIENTE, clienteAFormulario, clienteFormSchema, clienteVacio, formularioAPayload, type ClienteForm } from './schema';
import type { Cliente } from './types';

const FORM_ID = 'form-cliente';

export function ClienteModal({ cliente, onCerrar }: { cliente: Cliente | null; onCerrar: () => void }) {
  const guardar = useGuardarCliente();
  const editando = cliente !== null;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ClienteForm>({
    resolver: zodResolver(clienteFormSchema),
    defaultValues: cliente ? clienteAFormulario(cliente) : clienteVacio,
  });

  const enviar = handleSubmit(async (datos) => {
    try {
      await guardar.mutateAsync({ id: cliente?.id ?? null, datos: formularioAPayload(datos) });
      notificar.exito(editando ? 'Cliente actualizado' : 'Cliente registrado');
      onCerrar();
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, CAMPOS_CLIENTE) ? 'Revisa los campos marcados' : error);
    }
  });

  return (
    <Modal
      abierto
      icono={editando ? 'pencil' : 'user-plus'}
      titulo={editando ? 'Editar cliente' : 'Nuevo cliente'}
      ocupado={guardar.isPending}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={guardar.isPending} onCancelar={onCerrar} />}
    >
      <form id={FORM_ID} onSubmit={enviar} noValidate autoComplete="off">
        <Campo id="cliente-nombre" etiqueta="Nombre completo o razón social" error={errors.nombre?.message}>
          <input id="cliente-nombre" className="form-control" placeholder="Ej: Juan Pérez" {...register('nombre')} />
        </Campo>
        <div className="row">
          <div className="col-sm-6">
            <Campo id="cliente-telefono" etiqueta="Teléfono (opcional)" error={errors.telefono?.message}>
              <span className="input-icon input-icon-right block">
                <input id="cliente-telefono" className="form-control" inputMode="tel" placeholder="Ej: 70012345" {...register('telefono')} />
                <i className="ace-icon fa fa-phone" aria-hidden="true" />
              </span>
            </Campo>
          </div>
          <div className="col-sm-6">
            <Campo id="cliente-direccion" etiqueta="Dirección (opcional)" error={errors.direccion?.message}>
              <input id="cliente-direccion" className="form-control" placeholder="Ej: Av. Busch 123" {...register('direccion')} />
            </Campo>
          </div>
        </div>
      </form>
    </Modal>
  );
}
