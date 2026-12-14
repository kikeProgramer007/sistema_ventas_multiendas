import { useState } from 'react';
import { http } from '@/shared/api/http';
import { Campo } from '@/shared/components/Campo';
import { Widget } from '@/shared/components/Widget';
import './registro.css';

const PASOS = [
  { titulo: 'Crea tu administrador', icono: 'user' },
  { titulo: 'Registra tu tienda', icono: 'building-o' },
  { titulo: 'Confirma tu tienda', icono: 'check' },
] as const;

export function Registro() {
  const [paso, setPaso] = useState(0);
  const [datos, set] = useState({
    nombre: '',
    usuario: '',
    clave: '',
    confirmar: '',
    rubro: '',
    tienda: '',
    direccion: '',
    telefono: '',
    nit: '',
  });
  const [error, avisar] = useState('');
  const [ocupado, esperar] = useState(false);

  function cambiar(k: keyof typeof datos, valor: string) {
    set({ ...datos, [k]: valor });
  }

  function campo(k: keyof typeof datos, titulo: string, tipo = 'text', max = 100) {
    return (
      <Campo id={`registro-${k}`} etiqueta={titulo}>
        <input
          id={`registro-${k}`}
          className="form-control"
          type={tipo}
          required={k !== 'telefono' && k !== 'nit'}
          autoComplete={tipo === 'password' ? 'new-password' : 'off'}
          minLength={tipo === 'password' ? 8 : 1}
          maxLength={max}
          pattern={k === 'usuario' ? '[a-zA-Z0-9_.\\x2D]{3,30}' : undefined}
          value={datos[k]}
          onChange={(e) => cambiar(k, e.target.value)}
        />
      </Campo>
    );
  }

  async function siguiente() {
    avisar('');
    const { confirmar, ...body } = datos;
    if (confirmar !== body.clave) {
      avisar('Las contraseñas deben coincidir');
      return;
    }
    if (paso < 2) {
      setPaso(paso + 1);
      return;
    }
    esperar(true);
    try {
      await http('/tienda', { method: 'POST', body });
      location.reload();
    } catch (e) {
      avisar((e as Error).message);
      esperar(false);
    }
  }

  const farmacia = datos.rubro === 'FARMACIA';
  const actual = PASOS[paso];

  return (
    <main className="pharmacy-app tema-compacto registro-inicial">
      <div className="registro-caja">
        <Widget titulo={actual.titulo} icono={actual.icono}>
          <form
            className="padding-form"
            onSubmit={(e) => {
              e.preventDefault();
              void siguiente();
            }}
          >
            <p className="registro-paso">BITSYS Comercial · Paso {paso + 1} de 3</p>

            {paso === 0 && (
              <>
                {campo('nombre', 'Nombre completo')}
                {campo('usuario', 'Usuario (3 a 30 caracteres)', 'text', 30)}
                {campo('clave', 'Contraseña (mínimo 8 caracteres)', 'password', 64)}
                {campo('confirmar', 'Repite la contraseña', 'password', 64)}
              </>
            )}

            {paso === 1 && (
              <>
                <Campo id="registro-rubro" etiqueta="Tipo de negocio">
                  <select
                    id="registro-rubro"
                    className="form-control"
                    required
                    value={datos.rubro}
                    onChange={(e) => cambiar('rubro', e.target.value)}
                  >
                    <option value="">Elige tu rubro</option>
                    <option value="FARMACIA">Farmacia</option>
                    <option value="REPUESTOS">Venta de repuestos</option>
                  </select>
                </Campo>
                {campo('tienda', 'Nombre de la tienda')}
                {campo('direccion', 'Dirección')}
                <div className="row">
                  <div className="col-sm-6">{campo('telefono', 'Teléfono (opcional)', 'tel', 20)}</div>
                  <div className="col-sm-6">{campo('nit', 'NIT (opcional)', 'text', 25)}</div>
                </div>
              </>
            )}

            {paso === 2 && (
              <div className="registro-confirmacion">
                <dl className="datos-venta registro-resumen">
                  <div>
                    <dt>Tienda</dt>
                    <dd>{datos.tienda}</dd>
                  </div>
                  <div>
                    <dt>Rubro</dt>
                    <dd>{farmacia ? 'Farmacia' : 'Venta de repuestos'}</dd>
                  </div>
                  <div>
                    <dt>Dirección</dt>
                    <dd>{datos.direccion}</dd>
                  </div>
                  <div>
                    <dt>Administrador</dt>
                    <dd>
                      {datos.nombre} ({datos.usuario})
                    </dd>
                  </div>
                  {datos.telefono && (
                    <div>
                      <dt>Teléfono</dt>
                      <dd>{datos.telefono}</dd>
                    </div>
                  )}
                  {datos.nit && (
                    <div>
                      <dt>NIT</dt>
                      <dd>{datos.nit}</dd>
                    </div>
                  )}
                </dl>

                <section className="registro-bloque">
                  <h4 className="header smaller lighter blue">Módulos incluidos</h4>
                  <ul className="registro-modulos">
                    <li>Ventas, compras, caja, inventario y reportes</li>
                    {farmacia ? (
                      <>
                        <li>Servicios y laboratorios</li>
                        <li>Control de vencimientos</li>
                      </>
                    ) : (
                      <>
                        <li>Cotizaciones</li>
                        <li>Referencias OEM y compatibilidad vehicular</li>
                      </>
                    )}
                  </ul>
                </section>

                <p className="alert alert-info alerta-compacta registro-aviso">
                  <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> El rubro queda fijo al crear la tienda. Después puedes activar o desactivar módulos en Configuración.
                </p>
              </div>
            )}

            {error && (
              <div className="alert alert-danger alerta-compacta" role="alert">
                {error}
              </div>
            )}

            <footer className="registro-acciones">
              {paso > 0 && (
                <button
                  className="btn btn-default btn-sm"
                  type="button"
                  disabled={ocupado}
                  onClick={() => {
                    avisar('');
                    setPaso(paso - 1);
                  }}
                >
                  Atrás
                </button>
              )}
              <button className="btn btn-primary btn-sm" disabled={ocupado}>
                <i className={`ace-icon fa ${ocupado ? 'fa-spinner fa-spin' : paso === 2 ? 'fa-check' : 'fa-arrow-right'}`} aria-hidden="true" />{' '}
                {ocupado ? 'Guardando…' : paso === 2 ? 'Guardar e iniciar sesión' : 'Continuar'}
              </button>
            </footer>
          </form>
        </Widget>
      </div>
    </main>
  );
}
