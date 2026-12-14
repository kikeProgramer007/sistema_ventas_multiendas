import { useEffect, useState, type ReactNode } from 'react';
import { useForm, useWatch, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {Modulos} from '@/features/tienda/Modulos';
import { z } from 'zod';
import { Campo } from '@/shared/components/Campo';
import { Widget } from '@/shared/components/Widget';
import { notificar } from '@/shared/utils/notificar';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { useConfiguracion, useGuardarConfiguracion } from './hooks';
import type { Configuracion } from './api';
import { RespaldosWidget } from './RespaldosWidget';
import { LicenciaWidget } from '@/features/licencia/LicenciaWidget';
import { SonidosWidget } from './sonidos/SonidosWidget';
import { AlertaError } from '@/shared/components/AlertaError';
import { LogoEmpresa } from './LogoEmpresa';
import { Interruptor } from '@/shared/components/Interruptor';

const schema = z.object({
  nombre: z.string().trim().min(1, 'Ingresa el nombre de la tienda').max(100, 'Máximo 100 caracteres'),
  telefono: z.string().trim().max(30, 'Máximo 30 caracteres').regex(/^[0-9+\-\s()]*$/, 'Solo números, espacios y + - ( )'),
  email: z.union([z.literal(''), z.email('Correo no válido')]),
  direccion: z.string().trim().max(200, 'Máximo 200 caracteres'),
  diasPorVencer: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Ingresa un número de días')
    .refine((v) => Number(v) >= 1 && Number(v) <= 365, 'Entre 1 y 365 días'),
  pieTicket: z.string().trim().max(200, 'Máximo 200 caracteres').refine((v) => v.split('\n').length <= 3, 'Máximo 3 líneas'),
  cajaDiaAnterior: z.enum(['avisar', 'bloquear']),
  horasAvisoCaja: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Ingresa un número de horas')
    .refine((v) => Number(v) >= 1 && Number(v) <= 72, 'Entre 1 y 72 horas'),
  comprasDescuentanCaja: z.boolean(),
});
type Formulario = z.infer<typeof schema>;
type CampoForm = keyof Formulario;
const CAMPOS = ['nombre', 'telefono', 'email', 'direccion', 'diasPorVencer', 'pieTicket', 'cajaDiaAnterior', 'horasAvisoCaja', 'comprasDescuentanCaja'] as const;

const aFormulario = ({ nombre, telefono, email, direccion, diasPorVencer, pieTicket, cajaDiaAnterior, horasAvisoCaja, comprasDescuentanCaja }: Configuracion): Formulario => ({
  nombre, telefono, email, direccion, pieTicket, diasPorVencer: String(diasPorVencer), cajaDiaAnterior, horasAvisoCaja: String(horasAvisoCaja), comprasDescuentanCaja,
});

// Pestañas (nav-tabs de Ace, mismo estilo que Reportes). Las tres primeras comparten un solo formulario.
const PESTANAS = [
  { id: 'farmacia', icono: 'building-o', texto: 'Tienda', campos: ['nombre', 'direccion', 'telefono', 'email', 'diasPorVencer'] },
  { id: 'ticket', icono: 'file-text-o', texto: 'Ticket', campos: ['pieTicket'] },
  { id: 'caja', icono: 'lock', texto: 'Control de caja', campos: ['cajaDiaAnterior', 'horasAvisoCaja', 'comprasDescuentanCaja'] },
  { id: 'sonidos', icono: 'volume-up', texto: 'Sonidos', campos: [] },
  { id: 'respaldos', icono: 'hdd-o', texto: 'Respaldos', campos: [] },
  { id: 'licencia', icono: 'certificate', texto: 'Licencia', campos: [] },
  {id:'personalizacion',icono:'sliders',texto:'Personalización',campos:[] },
] as const satisfies readonly { id: string; icono: string; texto: string; campos: readonly CampoForm[] }[];

type Pestana = (typeof PESTANAS)[number]['id'];

const pestanaDeCampo = (campo: string): Pestana | undefined => PESTANAS.find((p) => (p.campos as readonly string[]).includes(campo))?.id;

/** La pestaña se recuerda en la dirección (#sonidos): al recargar se queda donde estaba. */
function pestanaInicial(): Pestana {
  const hash = window.location.hash.slice(1);
  return PESTANAS.some((p) => p.id === hash) ? (hash as Pestana) : 'farmacia';
}

// Configuración: datos de la tienda, ticket, control de caja, sonidos, respaldos y licencia.
export function ConfiguracionPage() {
  const consulta = useConfiguracion();
  const guardar = useGuardarConfiguracion();
  const [pestana, setPestana] = useState<Pestana>(pestanaInicial);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    getFieldState,
    control,
    formState: { errors, isDirty, dirtyFields },
  } = useForm<Formulario>({ resolver: zodResolver(schema), defaultValues: { nombre: '', telefono: '', email: '', direccion: '', diasPorVencer: '60', pieTicket: '', cajaDiaAnterior: 'avisar', horasAvisoCaja: '12', comprasDescuentanCaja: false } });
  const vista = useWatch({ control });
  const comprasDescuentanCaja = vista.comprasDescuentanCaja ?? false;

  useEffect(() => {
    if (consulta.data) reset(aFormulario(consulta.data));
  }, [consulta.data, reset]);

  const cambiarPestana = (id: Pestana) => {
    setPestana(id);
    window.history.replaceState(window.history.state, '', `#${id}`);
  };

  /** Si el error está en otra pestaña, se va a ella para que se vea. */
  const irAlError = (campo: string | undefined) => {
    const destino = campo && pestanaDeCampo(campo);
    if (destino && destino !== pestana) cambiarPestana(destino);
  };

  const enviar = handleSubmit(
    async (datos) => {
      try {
        reset(aFormulario(await guardar.mutateAsync({ ...datos, diasPorVencer: Number(datos.diasPorVencer), horasAvisoCaja: Number(datos.horasAvisoCaja) })));
        notificar.exito('Configuración guardada');
      } catch (error) {
        if (marcarErroresDeCampos(error, setError, CAMPOS)) {
          irAlError(CAMPOS.find((c) => getFieldState(c).error));
          notificar.error('Revisa los campos marcados');
        } else notificar.error(error);
      }
    },
    (fallas: FieldErrors<Formulario>) => {
      irAlError(CAMPOS.find((c) => fallas[c]));
      notificar.error('Revisa los campos marcados');
    },
  );

  if (consulta.isError) return <AlertaError error={consulta.error} />;

  const cargando = consulta.isLoading;
  const conCambios = (id: Pestana) => PESTANAS.find((p) => p.id === id)!.campos.some((c) => dirtyFields[c]);

  /** Guardar / Descartar: guarda las tres pestañas del formulario juntas. */
  const acciones = (
    <div className="form-actions-bar">
      <button type="submit" className="btn btn-sm btn-primary" disabled={guardar.isPending || !isDirty}>
        <i className={`ace-icon fa ${guardar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Guardar cambios
      </button>
      {isDirty && (
        <button type="button" className="btn btn-sm btn-default" onClick={() => consulta.data && reset(aFormulario(consulta.data))}>
          Descartar
        </button>
      )}
    </div>
  );

  const formulario = (titulo: string, icono: string, contenido: ReactNode) => (
    <Widget titulo={titulo} icono={icono}>
      <form className="padding-form" onSubmit={enviar} noValidate>
        {contenido}
        {acciones}
      </form>
    </Widget>
  );

  const vistaTicket = (
    <Widget titulo="Así se verá en el ticket" icono="file-text-o">
      <div className="vista-ticket" aria-label="Vista previa del ticket">
        {consulta.data?.logo && <img className="vista-ticket-logo" src={consulta.data.logo} alt="" />}
        <strong className="vista-ticket-nombre">{vista.nombre || 'Nombre de la tienda'}</strong>
        {vista.direccion && <span>{vista.direccion}</span>}
        {vista.telefono && <span>Tel.: {vista.telefono}</span>}
        <hr />
        <strong>TICKET N° 000123</strong>
        <small className="text-muted">Fecha, cliente, productos y total…</small>
        {vista.pieTicket?.trim() && (
          <>
            <hr />
            <span className="vista-ticket-pie">{vista.pieTicket.trim()}</span>
          </>
        )}
      </div>
    </Widget>
  );

  return (
    <>

      <ul className="nav nav-tabs pestanas-reporte" role="tablist">
        {PESTANAS.map(({ id, icono, texto }) => (
          <li key={id} className={pestana === id ? 'active' : undefined} role="presentation">
            <a href={`#${id}`} role="tab" aria-selected={pestana === id} onClick={(e) => { e.preventDefault(); cambiarPestana(id); }}>
              <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" /> <span className="texto-pestana">{texto}</span>
              {conCambios(id) && <i className="ace-icon fa fa-circle pestana-cambios" title="Cambios sin guardar" aria-label="Cambios sin guardar" />}
            </a>
          </li>
        ))}
      </ul>

      <div className="contenido-pestana" role="tabpanel">
        {/* Días para "por vencer": no se edita aquí, pero viaja con el formulario para no perderlo al guardar. */}
        <input type="hidden" {...register('diasPorVencer')} />

        {pestana === 'farmacia' && (
          <div className="row">
            <div className="col-md-7">
              {formulario(
                'Datos de la tienda',
                'building-o',
                <>
                  <Campo id="cfg-nombre" etiqueta="Nombre de la tienda" error={errors.nombre?.message}>
                    <input id="cfg-nombre" className="form-control" placeholder="Ej: Comercial Santa Rosa" disabled={cargando} {...register('nombre')} />
                  </Campo>
                  <Campo id="cfg-direccion" etiqueta="Dirección" error={errors.direccion?.message}>
                    <input id="cfg-direccion" className="form-control" placeholder="Ej: Av. 6 de Agosto 1234, La Paz" disabled={cargando} {...register('direccion')} />
                  </Campo>
                  <div className="row">
                    <div className="col-sm-6">
                      <Campo id="cfg-telefono" etiqueta="Teléfono" error={errors.telefono?.message}>
                        <input id="cfg-telefono" className="form-control" inputMode="tel" placeholder="Ej: (2) 2412345" disabled={cargando} {...register('telefono')} />
                      </Campo>
                    </div>
                    <div className="col-sm-6">
                      <Campo id="cfg-email" etiqueta="Correo" error={errors.email?.message}>
                        <input id="cfg-email" type="email" className="form-control" placeholder="Ej: contacto@tienda.bo" disabled={cargando} {...register('email')} />
                      </Campo>
                    </div>
                  </div>
                  <h4 className="header smaller lighter blue">
                    <i className="ace-icon fa fa-picture-o" aria-hidden="true" /> Logo de la empresa
                  </h4>
                  <LogoEmpresa logo={consulta.data?.logo ?? null} />
                </>,
              )}
            </div>
            <div className="col-md-5">{vistaTicket}</div>
          </div>
        )}

        {pestana === 'ticket' && (
          <div className="row">
            <div className="col-md-7">
              {formulario(
                'Ticket',
                'file-text-o',
                <>
                  <Campo id="cfg-pie" etiqueta="Pie del ticket (mensaje al final)" error={errors.pieTicket?.message}>
                    <textarea id="cfg-pie" className="form-control" rows={3} maxLength={200} placeholder="Ej: Gracias por su preferencia" disabled={cargando} {...register('pieTicket')} />
                  </Campo>
                  <p className="nota-stock">Hasta 3 líneas. Déjalo vacío si no quieres mensaje al final del ticket. El nombre, la dirección, el teléfono y el logo se cambian en la pestaña Tienda.</p>
                </>,
              )}
            </div>
            <div className="col-md-5">{vistaTicket}</div>
          </div>
        )}

        {pestana === 'caja' && (
          <div className="row">
            <div className="col-lg-8">
              {formulario(
                'Control de caja',
                'lock',
                <>
                  <div className="row">
                    <div className="col-sm-6">
                      <Campo id="cfg-caja-dia" etiqueta="Si la caja quedó abierta de un día anterior" error={errors.cajaDiaAnterior?.message}>
                        <select id="cfg-caja-dia" className="form-control" disabled={cargando} {...register('cajaDiaAnterior')}>
                          <option value="avisar">Solo avisar al cajero</option>
                          <option value="bloquear">No dejar vender hasta cerrarla</option>
                        </select>
                      </Campo>
                    </div>
                    <div className="col-sm-6">
                      <Campo id="cfg-horas-caja" etiqueta="Avisar al administrador si una caja lleva abierta más de" error={errors.horasAvisoCaja?.message}>
                        <div className="input-group">
                          <input id="cfg-horas-caja" type="number" min={1} max={72} className="form-control" disabled={cargando} {...register('horasAvisoCaja')} />
                          <span className="input-group-addon">horas</span>
                        </div>
                      </Campo>
                    </div>
                  </div>
                  <p className="nota-stock">
                    Cada cajero debe cerrar su caja al terminar el día (contando el efectivo). Si la deja abierta, al día siguiente verá un aviso en todas las pantallas;
                    con "No dejar vender", tendrá que cerrarla y abrir una nueva antes de vender o mover efectivo. El aviso al administrador llega a la campana y se repite cada 24 horas.
                  </p>
                  <div className="cfg-interruptor">
                    <Interruptor id="cfg-compras-caja" disabled={cargando}
                      etiqueta={comprasDescuentanCaja ? 'Permitir descontar compras de la caja' : 'Las compras no tocan la caja'}
                      {...register('comprasDescuentanCaja')} />
                    <p className="nota-stock">
                      {comprasDescuentanCaja
                        ? 'En cada compra aparece el switch "Descontar de caja". Si se marca, el efectivo (o la parte en efectivo de un pago mixto) sale de la caja abierta de quien la registra y se resta del efectivo esperado al cerrar; para eso hay que tener la caja abierta. Si no se marca, la compra no toca la caja.'
                        : 'Las compras guardan su forma de pago (efectivo, QR o mixto), pero el dinero no sale de la caja: úsalo si al proveedor se le paga con otro dinero (del dueño, del banco).'}
                    </p>
                  </div>
                </>,
              )}
            </div>
          </div>
        )}

        <div hidden={pestana!=='personalizacion'}><Modulos otrosCambios={isDirty}/></div>
        {pestana === 'sonidos' && <SonidosWidget />}

        {pestana === 'respaldos' && (
          <div className="row">
            <div className="col-lg-8">
              <RespaldosWidget />
            </div>
          </div>
        )}

        {pestana === 'licencia' && (
          <div className="row">
            <div className="col-lg-8">
              <LicenciaWidget />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
