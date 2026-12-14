import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { tokenStorage } from '@/shared/api/tokenStorage';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { Campo } from '@/shared/components/Campo';
import { Modal } from '@/shared/components/Modal';
import { BotonesModal } from '@/shared/components/BotonesModal';
import { notificar } from '@/shared/utils/notificar';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { authApi } from './api';

const schema = z
  .object({
    actual: z.string().min(1, 'Ingresa tu contraseña actual'),
    nueva: z.string().min(6, 'Mínimo 6 caracteres').max(100, 'Máximo 100 caracteres'),
    confirmar: z.string(),
  })
  .refine((d) => d.nueva === d.confirmar, { path: ['confirmar'], message: 'Las contraseñas no coinciden' })
  .refine((d) => d.nueva !== d.actual, { path: ['nueva'], message: 'Debe ser distinta a la actual' });
type Formulario = z.infer<typeof schema>;

const FORM_ID = 'form-mi-clave';

// Cualquier usuario puede cambiar su propia contraseña (menú de la barra superior).
export function CambiarClaveModal({ onCerrar }: { onCerrar: () => void }) {
  const cambiar = useMutation({ mutationFn: (f: Formulario) => authApi.cambiarMiClave(f.actual, f.nueva) });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Formulario>({ resolver: zodResolver(schema), defaultValues: { actual: '', nueva: '', confirmar: '' } });

  const enviar = handleSubmit(async (datos) => {
    try {
      const { token } = await cambiar.mutateAsync(datos);
      // Las sesiones abiertas en otras PCs se cierran; esta sigue con el token nuevo.
      tokenStorage.guardar(token);
      notificar.exito('Tu contraseña fue actualizada. Se cerró tu sesión en otras PCs.');
      onCerrar();
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, ['actual', 'nueva'] as const) ? 'Revisa los campos marcados' : error);
    }
  });

  return (
    <Modal
      abierto
      tamano="sm"
      icono="key"
      titulo="Cambiar mi contraseña"
      ocupado={cambiar.isPending}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={cambiar.isPending} onCancelar={onCerrar} textoGuardar="Cambiar" />}
    >
      <form id={FORM_ID} onSubmit={enviar} noValidate>
        <Campo id="clave-actual" etiqueta="Contraseña actual" error={errors.actual?.message}>
          <input id="clave-actual" type="password" className="form-control" autoComplete="current-password" {...register('actual')} />
        </Campo>
        <Campo id="clave-nueva" etiqueta="Contraseña nueva" error={errors.nueva?.message}>
          <input id="clave-nueva" type="password" className="form-control" placeholder="Mínimo 6 caracteres" autoComplete="new-password" {...register('nueva')} />
        </Campo>
        <Campo id="clave-confirmar" etiqueta="Repetir contraseña nueva" error={errors.confirmar?.message}>
          <input id="clave-confirmar" type="password" className="form-control" autoComplete="new-password" {...register('confirmar')} />
        </Campo>
      </form>
    </Modal>
  );
}
