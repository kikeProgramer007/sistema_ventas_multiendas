import { useState } from 'react';
import { useForm, type DefaultValues, type FieldValues, type Path, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ZodType } from 'zod';
import { useAuth } from '@/features/auth/AuthContext';
import { ApiError } from '@/shared/api/http';
import { useListado } from '@/shared/hooks/useListado';
import { exportar } from '@/shared/utils/exportar';
import { BarraFiltros } from '@/shared/components/BarraFiltros';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { avisar, notificar } from '@/shared/utils/notificar';
import { paginarLocal } from '@/shared/utils/paginarLocal';
import { BotonesFila } from '@/shared/components/BotonesFila';
import { Campo } from '@/shared/components/Campo';
import { Modal } from '@/shared/components/Modal';
import { TablaPaginada, valorDeColumna, type Columna } from '@/shared/components/TablaPaginada';
import { Tooltip } from '@/shared/components/Tooltip';
import { Widget } from '@/shared/components/Widget';
import type { ApiCatalogo } from './api';
import { useCrudCatalogo } from './hooks';
import type { RegistroCatalogo } from './types';

// Pantalla genérica de catálogo (tipos, presentaciones, laboratorios):
// tabla + modal para crear/editar + eliminar con confirmación.
// Cada catálogo solo describe sus campos y columnas (ver *Page.tsx de esta carpeta).

export interface CampoCatalogo<F> {
  nombre: Path<F & FieldValues>;
  etiqueta: string;
  placeholder: string;
  maxLength: number;
  /** Ej: "Bs" para montos (se muestra a la izquierda del campo). */
  prefijo?: string;
  inputMode?: 'decimal' | 'numeric' | 'text';
  /** Si viene, el campo es una grilla de íconos para elegir uno (valor = nombre del ícono sin "fa-"). */
  iconos?: readonly { valor: string; texto: string }[];
}

export interface ConfigCatalogo<T extends RegistroCatalogo, F extends FieldValues> {
  singular: string; // "tipo"
  plural: string; // "Tipos"
  icono: string;
  permiso: string;
  queryKey: readonly unknown[];
  api: ApiCatalogo<T, F>;
  schema: ZodType<F, F>;
  vacio: F;
  aFormulario: (registro: T) => F;
  campos: CampoCatalogo<F>[];
  /** Columnas propias además de "#", "Productos" y "Acciones". */
  columnas: Columna<T>[];
  textoBuscable: (registro: T) => string;
  /** false para catálogos que no se asignan a productos (ej: servicios). */
  conteoProductos?: boolean;
  /** Nombre en /api/catalogos/exportar/:catalogo (tipos, presentaciones, laboratorios, servicios, proveedores). */
  exportar: string;
}

export function CatalogoPage<T extends RegistroCatalogo, F extends FieldValues>({ config }: { config: ConfigCatalogo<T, F> }) {
  const { puede } = useAuth();
  const editable = puede(config.permiso);
  const listado = useListado(10);
  const { listado: consulta, guardar, desactivar } = useCrudCatalogo(config.queryKey, config.api);
  // undefined = modal cerrado | null = nuevo | T = editando
  const [enModal, setEnModal] = useState<T | null | undefined>(undefined);

  const eliminar = async (registro: T) => {
    if ((registro.productos ?? 0) > 0) {
      await avisar(
        'No se puede eliminar',
        `"${registro.nombre}" está asignado a ${registro.productos} producto(s). Cámbialos a otro ${config.singular} primero.`,
      );
      return;
    }
    const ok = await notificar.confirmar(`¿Eliminar ${config.singular}?`, `"${registro.nombre}" ya no estará disponible.`, 'Sí, eliminar');
    if (!ok) return;
    try {
      await desactivar.mutateAsync(registro.id);
      notificar.exito(`${capitalizar(config.singular)} eliminado`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) await avisar('No se puede eliminar', error.message);
      else notificar.error(error);
    }
  };

  const columnas: Columna<T>[] = [
    { titulo: '#', ocultarEnMovil: true, orden: 'id', valorOrden: (r) => r.id, celda: (r) => r.id, className: 'col-id' },
    ...config.columnas,
    ...(config.conteoProductos === false
      ? []
      : [{
          titulo: 'Productos',
          className: 'text-center',
          orden: 'productos',
          valorOrden: (r: T) => r.productos ?? 0,
          celda: (r: T) => <span className={`badge ${(r.productos ?? 0) > 0 ? 'badge-info' : 'badge-grey'}`}>{r.productos ?? 0}</span>,
        }]),
    ...(editable
      ? [{
          titulo: 'Acciones',
          className: 'col-acciones',
          celda: (r: T) => (
            <BotonesFila nombre={r.nombre} onEditar={() => setEnModal(r)} onEliminar={() => eliminar(r)} deshabilitado={desactivar.isPending} />
          ),
        }]
      : []),
  ];

  return (
    <>
      <Widget
        titulo={`Lista de ${config.plural.toLowerCase()}`}
        icono={config.icono}
        acciones={
          editable && (
            <Tooltip texto={`Agregar un ${config.singular} nuevo`}>
              <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setEnModal(null)}>
                <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nuevo {config.singular}
              </button>
            </Tooltip>
          )
        }
      >
        <BarraFiltros
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion={config.plural}
          archivo={config.exportar}
          exportar={(formato) => exportar(`/catalogos/exportar/${config.exportar}`, formato, { q: listado.parametros.q })}
        />
        <TablaPaginada
          ocultarBuscador
          columnas={columnas}
          resultado={paginarLocal(consulta.data, listado.parametros, config.textoBuscable, valorDeColumna(columnas))}
          cargando={consulta.isFetching}
          error={consulta.isError ? consulta.error : null}
          claveFila={(r) => r.id}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
          orden={listado.orden}
          onOrdenar={listado.ordenar}
        />
      </Widget>

      {enModal !== undefined && (
        <FormularioCatalogo
          config={config}
          registro={enModal}
          guardando={guardar.isPending}
          onGuardar={(datos) => guardar.mutateAsync({ id: enModal?.id ?? null, datos })}
          onCerrar={() => setEnModal(undefined)}
        />
      )}
    </>
  );
}

interface PropsFormulario<T extends RegistroCatalogo, F extends FieldValues> {
  config: ConfigCatalogo<T, F>;
  registro: T | null;
  guardando: boolean;
  onGuardar: (datos: F) => Promise<unknown>;
  onCerrar: () => void;
}

function FormularioCatalogo<T extends RegistroCatalogo, F extends FieldValues>({
  config,
  registro,
  guardando,
  onGuardar,
  onCerrar,
}: PropsFormulario<T, F>) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<F>({
    resolver: zodResolver(config.schema) as Resolver<F>,
    defaultValues: (registro ? config.aFormulario(registro) : config.vacio) as DefaultValues<F>,
  });
  const nombresCampos = config.campos.map((c) => c.nombre);

  const enviar = handleSubmit(async (datos) => {
    try {
      await onGuardar(datos);
      notificar.exito(`${capitalizar(config.singular)} ${registro ? 'actualizado' : 'registrado'}`);
      onCerrar();
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, nombresCampos) ? 'Revisa los campos marcados' : error);
    }
  });

  const formId = `form-${config.singular}`;
  return (
    <Modal
      abierto
      titulo={registro ? `Editar ${config.singular}` : `Nuevo ${config.singular}`}
      icono={registro ? 'pencil' : 'plus-circle'}
      tamano="sm"
      ocupado={guardando}
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar} disabled={guardando}>
            <i className="ace-icon fa fa-times" aria-hidden="true" /> Cancelar
          </button>
          <button type="submit" form={formId} className="btn btn-sm btn-primary" disabled={guardando}>
            <i className={`ace-icon fa ${guardando ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Guardar
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={enviar} noValidate autoComplete="off">
        {config.campos.map((campo) => {
          const error = errors[campo.nombre]?.message;
          const id = `${config.singular}-${campo.nombre}`;
          return (
            <Campo key={campo.nombre} id={id} etiqueta={campo.etiqueta} error={typeof error === 'string' ? error : undefined}>
              {campo.iconos ? (
                <div className="selector-iconos" role="radiogroup" aria-label={campo.etiqueta}>
                  {campo.iconos.map((ic) => (
                    <label key={ic.valor} className="selector-icono" title={ic.texto}>
                      <input type="radio" value={ic.valor} {...register(campo.nombre)} />
                      <span className="selector-icono-caja"><i className={`ace-icon fa fa-${ic.valor}`} aria-hidden="true" /></span>
                      <span className="sr-only">{ic.texto}</span>
                    </label>
                  ))}
                </div>
              ) : campo.prefijo ? (
                <div className="input-group">
                  <span className="input-group-addon">{campo.prefijo}</span>
                  <input id={id} className="form-control" placeholder={campo.placeholder} maxLength={campo.maxLength} inputMode={campo.inputMode} {...register(campo.nombre)} />
                </div>
              ) : (
                <input id={id} className="form-control" placeholder={campo.placeholder} maxLength={campo.maxLength} inputMode={campo.inputMode} {...register(campo.nombre)} />
              )}
            </Campo>
          );
        })}
      </form>
    </Modal>
  );
}

function capitalizar(texto: string) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
