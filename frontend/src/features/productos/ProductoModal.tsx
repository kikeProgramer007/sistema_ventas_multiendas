import { CamposFarmacia } from '@/rubros/farmacia/CamposFarmacia';
import { FormularioRepuesto } from '@/rubros/repuestos/FormularioRepuesto';
import { perfil } from '@/features/tienda/perfil';
import { esRepuestos } from '@/features/tienda/perfil';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Campo } from '@/shared/components/Campo';
import { Interruptor } from '@/shared/components/Interruptor';
import { Modal } from '@/shared/components/Modal';
import { notificar } from '@/shared/utils/notificar';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { usePresentaciones, useTipos } from '@/features/catalogos/hooks';
import { useGuardarProducto } from './hooks';
import { SelectorCatalogo } from './SelectorCatalogo';
import { ControlCantidad } from '@/shared/components/ControlCantidad';
import { InputMonto } from '@/shared/components/InputMonto';
import {
  CAMPOS_PRODUCTO,
  formularioAPayload,
  gananciaDe,
  productoAFormulario,
  productoFormSchema,
  productoVacio,
  type ProductoForm,
} from './schema';
import type { Producto } from './types';
import { EMPAQUES, nombreEmpaque } from './empaques';
import { SelectorImagen, type CambioImagen } from './SelectorImagen';
import { productosApi } from './api';
import { productosKeys } from './hooks';
import { useQueryClient } from '@tanstack/react-query';

interface Props {
  /** Producto en edición; null = registrar uno nuevo. */
  producto: Producto | null;
  onCerrar: () => void;
}

const FORM_ID = 'form-producto';

export function ProductoModal({ producto, onCerrar }: Props) {
  const tipos = useTipos();
  const presentaciones = usePresentaciones();

  const guardar = useGuardarProducto();
  const editando = producto !== null;

  const metodos = useForm<ProductoForm>({
    resolver: zodResolver(productoFormSchema),
    defaultValues: producto ? productoAFormulario(producto) : productoVacio,
  });
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    control,
    formState: { errors },
  } = metodos;
  const repuestos = esRepuestos();

  // Repuestos: el código de tienda de un producto nuevo se sugiere correlativo (0001, 0002…). Se puede
  // cambiar; el servidor rechaza uno que ya usa otro artículo.
  useEffect(() => {
    if (editando || !repuestos) return;
    let vigente = true;
    productosApi
      .siguienteCodigo()
      .then(({ codigo }) => {
        if (vigente && !getValues('codigo')) setValue('codigo', codigo);
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [editando, repuestos, getValues, setValue]);
  const venderPorTira = useWatch({ control, name: 'venderPorTira' });
  const nombre = nombreEmpaque(useWatch({ control, name: 'empaque' })).toLowerCase();
  const precioVenta = useWatch({ control, name: 'precio' });
  const precioCompra = useWatch({ control, name: 'precioCompra' });
  const ganancia = gananciaDe(precioVenta ?? '', precioCompra ?? '');

  const [imagen, setImagen] = useState<CambioImagen>({ tipo: 'ninguno' });
  const queryClient = useQueryClient();

  const enviar = handleSubmit(async (formulario) => {
    let guardado;
    try {
      guardado = await guardar.mutateAsync({
        id: producto?.id ?? null,
        datos: formularioAPayload(formulario),
      });
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, CAMPOS_PRODUCTO) ? 'Revisa los campos marcados' : error);
      return;
    }
    // La foto se sube después de guardar el producto (un producto nuevo recién ahí tiene id).
    try {
      if (imagen.tipo === 'nueva') await productosApi.subirImagen(guardado.id, imagen.archivo);
      if (imagen.tipo === 'quitar') await productosApi.quitarImagen(guardado.id);
      if (imagen.tipo !== 'ninguno') void queryClient.invalidateQueries({ queryKey: productosKeys.todos });
      notificar.exito(editando ? 'Producto actualizado' : 'Producto registrado');
    } catch (error) {
      notificar.error(error, 'El producto se guardó, pero no la foto');
    }
    onCerrar();
  });

  const faltanCatalogos = [tipos.data, presentaciones.data].some((lista) => lista && lista.length === 0);

  // Piezas que las dos fichas comparten; Repuestos las acomoda en columnas y Farmacia en filas.
  const campoCodigo = (
    <Campo
      id="codigo"
      etiqueta={repuestos ? 'Código de tienda' : 'Código de barras'}
      ayuda={repuestos && !editando ? 'Se genera solo; puedes cambiarlo si no está en uso.' : undefined}
      error={errors.codigo?.message}
    >
      <span className="input-icon input-icon-right block">
        <input
          id="codigo"
          className="form-control"
          placeholder={repuestos ? 'Ej. 0003' : 'Escanea o escribe el código'}
          {...register('codigo')}
        />
        <i className={`ace-icon fa fa-${repuestos ? 'tag' : 'barcode'}`} aria-hidden="true" />
      </span>
    </Campo>
  );
  const campoNombre = (
    <Campo
      id="descripcion"
      etiqueta={
        repuestos ? (
          <>
            Nombre del artículo <span className="red">*</span>
          </>
        ) : (
          'Nombre comercial'
        )
      }
      error={errors.descripcion?.message}
    >
      <input
        id="descripcion"
        className="form-control"
        placeholder={repuestos ? 'Ej. Filtro de aceite' : 'Ej. Mebidox 600 mg'}
        {...register('descripcion')}
      />
    </Campo>
  );
  const obligatorio = (texto: string) =>
    repuestos ? (
      <>
        {texto} <span className="red">*</span>
      </>
    ) : (
      texto
    );
  const campoTipo = (
    <Campo id="tipoId" etiqueta={obligatorio('Tipo')} error={errors.tipoId?.message}>
      <Controller
        control={control}
        name="tipoId"
        render={({ field, fieldState }) => (
          <SelectorCatalogo catalogo="tipos" id="tipoId" valor={field.value} onCambiar={field.onChange} invalido={fieldState.invalid} />
        )}
      />
    </Campo>
  );
  const campoPresentacion = (
    <Campo id="presentacionId" etiqueta={obligatorio('Presentación')} error={errors.presentacionId?.message}>
      <Controller
        control={control}
        name="presentacionId"
        render={({ field, fieldState }) => (
          <SelectorCatalogo
            catalogo="presentaciones"
            id="presentacionId"
            valor={field.value}
            onCambiar={field.onChange}
            invalido={fieldState.invalid}
          />
        )}
      />
    </Campo>
  );
  const precios = [
    <Campo key="compra" id="precioCompra" etiqueta="Precio de compra" error={errors.precioCompra?.message}>
      <div className="input-group">
        <span className="input-group-addon">Bs</span>
        <InputMonto id="precioCompra" className="form-control" placeholder="0.00" {...register('precioCompra')} />
      </div>
    </Campo>,
    <Campo key="venta" id="precio" etiqueta={obligatorio('Precio de venta')} error={errors.precio?.message}>
      <div className="input-group">
        <span className="input-group-addon">Bs</span>
        <InputMonto id="precio" className="form-control" placeholder="0.00" {...register('precio')} />
      </div>
    </Campo>,
    <Campo key="ganancia" id="ganancia" etiqueta="Ganancia">
      <input
        id="ganancia"
        className="form-control"
        readOnly
        tabIndex={-1}
        aria-readonly="true"
        value={
          ganancia ? `Bs ${ganancia.monto.toFixed(2)}${ganancia.porcentaje === null ? '' : ` (${ganancia.porcentaje.toFixed(0)}%)`}` : ''
        }
        placeholder="—"
      />
    </Campo>,
    <Campo key="minimo" id="stockMinimo" etiqueta="Stock mínimo" error={errors.stockMinimo?.message}>
      <Controller
        control={control}
        name="stockMinimo"
        render={({ field, fieldState }) => (
          <ControlCantidad
            id="stockMinimo"
            etiqueta="Stock mínimo"
            min={0}
            max={100000}
            ancho="bloque"
            invalido={fieldState.invalid}
            valor={field.value === '' ? '' : Number(field.value)}
            onCambiar={(v) => field.onChange(String(v))}
          />
        )}
      />
    </Campo>,
  ];
  const ventaPorEmpaque = (
    <>
      {(perfil.empaques || venderPorTira) && (
        <div className="form-group form-group-sm">
          <Interruptor id="venderPorTira" etiqueta="También se vende por empaque" {...register('venderPorTira')} />
        </div>
      )}
      {venderPorTira && (
        <div className="row">
          <div className="col-sm-4">
            <Campo id="empaque" etiqueta="Empaque" error={errors.empaque?.message}>
              <select id="empaque" className="form-control" {...register('empaque')}>
                {EMPAQUES.map((e) => (
                  <option key={e.valor} value={e.valor}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <div className="col-sm-4">
            <Campo id="unidadesPorTira" etiqueta={`Unidades por ${nombre}`} error={errors.unidadesPorTira?.message}>
              <Controller
                control={control}
                name="unidadesPorTira"
                render={({ field, fieldState }) => (
                  <ControlCantidad
                    id="unidadesPorTira"
                    etiqueta={`Unidades por ${nombre}`}
                    min={2}
                    max={10000}
                    ancho="bloque"
                    invalido={fieldState.invalid}
                    valor={field.value === '' ? '' : Number(field.value)}
                    onCambiar={(v) => field.onChange(String(v))}
                  />
                )}
              />
            </Campo>
          </div>
          <div className="col-sm-4">
            <Campo id="precioTira" etiqueta={`Precio por ${nombre}`} error={errors.precioTira?.message}>
              <div className="input-group">
                <span className="input-group-addon">Bs</span>
                <InputMonto id="precioTira" className="form-control" placeholder="0.00" {...register('precioTira')} />
              </div>
            </Campo>
          </div>
        </div>
      )}
    </>
  );
  const ayudaStock = (
    <>
      El stock se carga con <strong>Compras</strong> y se corrige con un <strong>ajuste</strong> desde el catálogo.
      {venderPorTira ? ` Vender ${nombre === 'tira' ? 'una' : 'un'} ${nombre} descuenta esas unidades.` : ''}
    </>
  );
  const foto = <SelectorImagen actual={producto?.imagen ?? null} cambio={imagen} onCambiar={setImagen} />;

  return (
    <Modal
      abierto
      tamano={repuestos ? 'xl' : 'lg'}
      classNameDialogo={repuestos ? 'modal-formulario-repuesto' : ''}
      icono={editando ? 'pencil' : 'plus-circle'}
      titulo={editando ? `Editar producto` : 'Nuevo producto'}
      ocupado={guardar.isPending}
      onCerrar={onCerrar}
      pie={
        <>
          {repuestos && <small className="formulario-repuesto-nota">{ayudaStock}</small>}
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar} disabled={guardar.isPending}>
            <i className="ace-icon fa fa-times" aria-hidden="true" /> Cancelar
          </button>
          <button type="submit" form={FORM_ID} className="btn btn-sm btn-primary" disabled={guardar.isPending}>
            <i className={`ace-icon fa ${guardar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" />{' '}
            {editando ? 'Guardar cambios' : 'Registrar'}
          </button>
        </>
      }
    >
      {faltanCatalogos && (
        <div className="alert alert-warning">
          <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> Falta completar el catálogo: créalo con el botón{' '}
          <strong>Nuevo</strong> junto a cada campo.
        </div>
      )}
      <FormProvider {...metodos}>
        <form id={FORM_ID} onSubmit={enviar} noValidate autoComplete="off">
          {repuestos ? (
            <FormularioRepuesto
              foto={foto}
              codigo={campoCodigo}
              nombre={campoNombre}
              tipo={campoTipo}
              presentacion={campoPresentacion}
              precios={precios}
              extra={venderPorTira || perfil.empaques ? ventaPorEmpaque : undefined}
            />
          ) : (
            <>
              <h4 className="header smaller lighter blue">
                <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> Datos del producto
              </h4>
              <div className="row">
                <div className="col-sm-3 col-foto-producto">{foto}</div>
                <div className="col-sm-9">
                  {campoCodigo}
                  {campoNombre}
                </div>
              </div>
              <CamposFarmacia register={register} control={control} errors={errors} />
              <div className="row">
                <div className="col-sm-4">{campoTipo}</div>
                <div className="col-sm-4">{campoPresentacion}</div>
              </div>
              <div className="row">
                {precios.map((p, i) => (
                  <div key={i} className="col-sm-6 col-md-3">
                    {p}
                  </div>
                ))}
              </div>
              {ventaPorEmpaque}
              <p className="help-block">{ayudaStock}</p>
            </>
          )}
        </form>
      </FormProvider>
    </Modal>
  );
}
