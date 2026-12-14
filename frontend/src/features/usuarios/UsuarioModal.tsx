import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Campo } from '@/shared/components/Campo';
import { Interruptor } from '@/shared/components/Interruptor';
import { Modal } from '@/shared/components/Modal';
import { BotonesModal } from '@/shared/components/BotonesModal';
import { notificar } from '@/shared/utils/notificar';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { useAuth } from '@/features/auth/AuthContext';
import { useGuardarUsuario, usePermisos } from './hooks';
import { CAMPOS_USUARIO, formularioAPayload, usuarioAFormulario, usuarioFormSchema, usuarioVacio, type UsuarioForm } from './schema';
import type { Usuario } from './types';

const FORM_ID = 'form-usuario';

interface Props {
  usuario: Usuario | null;
  /** true si se está editando el propio usuario (no puede quitarse el rol de admin). */
  esUnoMismo: boolean;
  onCerrar: () => void;
}

export function UsuarioModal({ usuario, esUnoMismo, onCerrar }: Props) {
  const permisos = usePermisos();
  const guardar = useGuardarUsuario();
  const { recargarUsuario } = useAuth();
  const editando = usuario !== null;

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<UsuarioForm>({
    resolver: zodResolver(usuarioFormSchema),
    defaultValues: usuario ? usuarioAFormulario(usuario) : usuarioVacio,
  });
  const esAdmin = useWatch({ control, name: 'esAdmin' });

  const enviar = handleSubmit(async (datos) => {
    try {
      await guardar.mutateAsync({ id: usuario?.id ?? null, datos: formularioAPayload(datos) });
      notificar.exito(editando ? 'Usuario actualizado' : 'Usuario creado');
      if (esUnoMismo) await recargarUsuario(); // nombre o permisos propios cambiaron
      onCerrar();
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, CAMPOS_USUARIO) ? 'Revisa los campos marcados' : error);
    }
  });

  return (
    <Modal
      abierto
      tamano="lg"
      icono={editando ? 'pencil' : 'user-plus'}
      titulo={editando ? `Editar usuario: ${usuario.nombre}` : 'Nuevo usuario'}
      ocupado={guardar.isPending}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={guardar.isPending} onCancelar={onCerrar} textoGuardar={editando ? 'Guardar cambios' : 'Crear usuario'} />}
    >
      <form id={FORM_ID} onSubmit={enviar} noValidate autoComplete="off">
        <h4 className="header smaller lighter blue">Datos de la persona</h4>
        <div className="row">
          <div className="col-sm-6">
            <Campo id="usuario-nombre" etiqueta="Nombre completo" error={errors.nombre?.message}>
              <input id="usuario-nombre" className="form-control" placeholder="Ej: María López" {...register('nombre')} />
            </Campo>
          </div>
          <div className="col-sm-6">
            <Campo id="usuario-correo" etiqueta="Correo (opcional)" error={errors.correo?.message}>
              <input id="usuario-correo" type="email" className="form-control" placeholder="Ej: maria@tienda.bo" {...register('correo')} />
            </Campo>
          </div>
        </div>

        <h4 className="header smaller lighter blue">Acceso al sistema</h4>
        <div className="row">
          <div className={editando ? 'col-sm-6' : 'col-sm-4'}>
            <Campo id="usuario-usuario" etiqueta="Usuario" error={errors.usuario?.message}>
              <span className="input-icon block">
                <input id="usuario-usuario" className="form-control" placeholder="Ej: maria.lopez" autoCapitalize="none" {...register('usuario')} />
                <i className="ace-icon fa fa-user" aria-hidden="true" />
              </span>
            </Campo>
          </div>
          {!editando && (
            <>
              <div className="col-sm-4">
                <Campo id="usuario-clave" etiqueta="Contraseña" error={errors.clave?.message}>
                  <input id="usuario-clave" type="password" className="form-control" placeholder="Mínimo 6 caracteres" autoComplete="new-password" {...register('clave')} />
                </Campo>
              </div>
              <div className="col-sm-4">
                <Campo id="usuario-confirmar" etiqueta="Repetir contraseña" error={errors.confirmar?.message}>
                  <input id="usuario-confirmar" type="password" className="form-control" placeholder="Vuelve a escribirla" autoComplete="new-password" {...register('confirmar')} />
                </Campo>
              </div>
            </>
          )}
        </div>

        <h4 className="header smaller lighter blue">Rol y permisos</h4>
        <div className="form-group">
          {esUnoMismo && usuario?.esAdmin ? (
            <p className="rol-fijo">
              <span className="label label-info"><i className="ace-icon fa fa-shield" aria-hidden="true" /> Administrador</span>{' '}
              <small className="text-muted">No puedes quitarte a ti mismo el rol de administrador.</small>
            </p>
          ) : (
            <Interruptor id="usuario-admin" etiqueta="Administrador (acceso completo a todo el sistema)" {...register('esAdmin')} />
          )}
        </div>

        {esAdmin ? (
          <p className="alert alert-info alerta-compacta">
            <i className="ace-icon fa fa-shield" aria-hidden="true" /> El administrador puede entrar a todas las secciones y gestionar usuarios.
          </p>
        ) : (
          <>
            <div className="grilla-permisos" role="group" aria-label="Permisos" aria-describedby="permisos-ayuda">
              {permisos.isLoading && (
                <span className="text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando permisos…</span>
              )}
              {permisos.data?.map((p) => (
                <label key={p.clave} className="opcion-permiso">
                  <input type="checkbox" className="ace" value={p.clave} {...register('permisos')} />
                  <span className="lbl"> {p.nombre}</span>
                </label>
              ))}
            </div>
            <small id="permisos-ayuda" className={errors.permisos ? 'help-block' : 'text-muted'}>
              {errors.permisos?.message ?? 'Marca las secciones a las que podrá entrar.'}
            </small>
          </>
        )}
      </form>
    </Modal>
  );
}
