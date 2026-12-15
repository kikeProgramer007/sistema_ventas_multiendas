import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { mensajeDeError } from '@/shared/utils/errores';
import { useAuth } from './AuthContext';
import { useMarca } from '@/features/configuracion/hooks';
import { MARCA_GENERICA } from '@/features/configuracion/iconoPestana';
import { fondoLogin } from '@/assets/login/fondos';
import { perfil } from '@/features/tienda/perfil';

const loginSchema = z.object({
  usuario: z.string().trim().min(1, 'Ingresa tu usuario'),
  clave: z.string().min(1, 'Ingresa tu contraseña'),
});
type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { usuario, iniciarSesion } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const { data: marca } = useMarca();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema), defaultValues: { usuario: '', clave: '' } });

  const destino = (ubicacion.state as { desde?: string } | null)?.desde ?? '/';
  if (usuario) return <Navigate to={destino} replace />;

  const enviar = handleSubmit(async ({ usuario: nombre, clave }) => {
    setErrorGeneral(null);
    try {
      await iniciarSesion(nombre, clave);
      navegar(destino, { replace: true });
    } catch (error) {
      setErrorGeneral(mensajeDeError(error));
    }
  });

  return (
    <div className="login-page">
      <main className="login-layout">
        <section
          className="login-story"
          aria-label="BITSYS Comercial"
          style={{ ['--login-fondo' as string]: `url(${fondoLogin(perfil.rubro)})` }}
        >
          <div className="login-brand">
            <i className="fa fa-building-o" aria-hidden="true" /> {marca?.nombre ?? 'BITSYS Comercial'}
          </div>
          <div>
            <h1>Tu tienda, en un solo lugar.</h1>
            <p>Productos, clientes y ventas en un solo lugar. Todo listo para tu jornada.</p>
          </div>
          <small>Gestión comercial</small>
        </section>

        <section className="login-form-area" aria-labelledby="login-title">
          <div className="login-box">
            <img
              className={`login-logo${marca?.logo ? ' login-logo-empresa' : ''}`}
              src={marca?.logo ?? MARCA_GENERICA}
              alt={marca?.nombre ?? 'Comercio'}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = MARCA_GENERICA;
                e.currentTarget.classList.remove('login-logo-empresa');
              }}
            />
            <span className="page-eyebrow">BIENVENIDO/A</span>
            <h2 id="login-title">Iniciar sesión</h2>
            <p>Ingresa tus datos para acceder al sistema.</p>

            {errorGeneral && (
              <div className="alert alert-danger" role="alert">
                {errorGeneral}
              </div>
            )}

            <form onSubmit={enviar} noValidate>
              <div className={`form-group${errors.usuario ? ' has-error' : ''}`}>
                <label htmlFor="usuario">Usuario</label>
                <input
                  id="usuario"
                  className="form-control"
                  placeholder="Ingresa tu usuario"
                  autoComplete="username"
                  autoFocus
                  {...register('usuario')}
                />
                {errors.usuario && <span className="help-block">{errors.usuario.message}</span>}
              </div>
              <div className={`form-group${errors.clave ? ' has-error' : ''}`}>
                <label htmlFor="clave">Contraseña</label>
                <input
                  id="clave"
                  type="password"
                  className="form-control"
                  placeholder="Ingresa tu contraseña"
                  autoComplete="current-password"
                  {...register('clave')}
                />
                {errors.clave && <span className="help-block">{errors.clave.message}</span>}
              </div>
              <button className="btn btn-primary btn-block" type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <i className="fa fa-spinner fa-spin" aria-hidden="true" /> Ingresando…
                  </>
                ) : (
                  <>
                    Ingresar <i className="fa fa-arrow-right" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
            <div className="login-caption">
              <i className="fa fa-heartbeat" aria-hidden="true" /> Tu negocio, organizado.
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
