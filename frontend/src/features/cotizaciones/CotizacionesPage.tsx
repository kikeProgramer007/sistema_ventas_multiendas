import { useListado } from '@/shared/hooks/useListado';
import { exportar, consulta } from '@/shared/utils/exportar';
import { BarraFiltros, CampoFiltro } from '@/shared/components/BarraFiltros';
import { TablaPaginada } from '@/shared/components/TablaPaginada';
import { BotonesFila, BotonIcono } from '@/shared/components/BotonesFila';
import type { Paginado } from '@/shared/api/types';
import { Modal } from '@/shared/components/Modal';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { iconoProducto, perfil } from '@/features/tienda/perfil';
import { Widget } from '@/shared/components/Widget';
import { Tooltip } from '@/shared/components/Tooltip';
import { notificar } from '@/shared/utils/notificar';
import { useAuth } from '../auth/AuthContext';
import { configuracionApi } from '../configuracion/api';
import { BuscadorProductos } from '../ventas/BuscadorProductos';
import { CatalogoProductos, type ProductoCatalogo } from './CatalogoProductos';
import { ServiciosRapidos } from '../ventas/ServiciosRapidos';
import { SelectorCliente } from '../ventas/SelectorCliente';
import { aCentavos, aMonto } from '../ventas/dinero';
import type { ClienteVenta, ProductoVenta } from '../ventas/types';
import { reproducirSonido } from '@/shared/utils/sonidos';
import { BotonesModo, useModoProductos } from '../ventas/seleccion/ModoProductos';
import { ItemsSeleccionados, PrecioEnFila } from '../ventas/seleccion/ItemsSeleccionados';
import { TotalesSeleccion } from '../ventas/seleccion/TotalesSeleccion';
import { BarraSeleccionMovil } from '../ventas/seleccion/BarraSeleccionMovil';
import './cotizaciones.css';

/** Línea en edición. Precio (servicios) y descuento como texto, igual que en la caja. */
type Linea = {
  clave: string;
  productoId?: number;
  servicioId?: number;
  descripcion: string;
  detalle: string;
  cantidad: number;
  precioCentavos: number;
  precioTexto: string;
  descuento: string;
  /** Stock del producto (null/undefined = servicio o desconocido). */
  existencia?: number | null;
  imagen?: string | null;
};
type LineaGuardada = {
  codigo?: string | null;
  productoId?: number | null;
  servicioId?: number | null;
  descripcion: string;
  cantidad: number;
  precioCentavos: number;
  descuentoCentavos: number;
  existencia?: number | null;
};
type Documento = {
  usuario?: { nombre: string };
  revision: number;
  id: number;
  nombreCliente: string;
  clienteId: number;
  estado: string;
  totalCentavos: number;
  fecha: string;
  vence: string;
  observaciones: string;
  detalles: LineaGuardada[];
  ventaId?: number;
  historial: { estado: string; fecha: string }[];
};
type ConStock = { descripcion: string; productoId?: number | null; existencia?: number | null; cantidad: number };

const PUBLICO: ClienteVenta = { id: 1, nombre: 'Público general', telefono: '' };
const ABIERTAS = ['BORRADOR', 'PENDIENTE', 'APROBADA'];
const ESTADOS: Record<string, string> = {
  BORRADOR: 'label-default',
  PENDIENTE: 'label-warning',
  APROBADA: 'label-info',
  CONVERTIDA: 'label-success',
  RECHAZADA: 'label-danger',
  ANULADA: 'label-danger',
  VENCIDA: 'label-grey',
};
const METODOS = [
  { id: 'efectivo', texto: 'Efectivo', icono: 'money' },
  { id: 'qr', texto: 'QR', icono: 'qrcode' },
];
const fecha = (s: string) => new Date(s).toLocaleDateString('es-BO');
const numero = (id: number) => 'COT-' + String(id).padStart(6, '0');
const netoGuardado = (l: LineaGuardada) => l.cantidad * l.precioCentavos - l.descuentoCentavos;

function calcular(l: Linea): { total: number; descuento: number; error: string | null } {
  const precio = l.servicioId ? aCentavos(l.precioTexto) : l.precioCentavos;
  const descuento = aCentavos(l.descuento);
  if (precio === null || (l.servicioId && precio <= 0)) return { total: 0, descuento: 0, error: 'Ingresa el precio' };
  if (descuento === null) return { total: 0, descuento: 0, error: 'Descuento no válido' };
  const bruto = l.cantidad * precio;
  if (descuento > bruto) return { total: 0, descuento: 0, error: 'Mayor que el importe' };
  return { total: bruto - descuento, descuento, error: null };
}
/** Unidades que faltan para cubrir la línea con el stock actual (0 = alcanza o no aplica). */
const faltante = (l: ConStock) => (l.productoId && l.existencia != null && l.cantidad > l.existencia ? l.cantidad - l.existencia : 0);

/** Aviso de stock por línea: se ve al cotizar, antes de que el cliente llegue a la caja. */
function AvisoStock({ l }: { l: ConStock }) {
  const falta = faltante(l);
  if (!falta) return null;
  return (
    <span className="label label-warning label-sm" title={`Hay ${l.existencia} en stock`}>
      <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> {l.existencia === 0 ? 'Sin stock' : `Faltan ${falta}`}
    </span>
  );
}
function AlertaStock({ lineas, texto }: { lineas: ConStock[]; texto: string }) {
  const sinStock = lineas.filter((l) => faltante(l) > 0);
  if (!sinStock.length) return null;
  return (
    <div className="alert alert-warning alerta-compacta aviso-stock-cotizacion" role="status">
      <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> {texto} <strong>{sinStock.map((l) => l.descripcion).join(', ')}</strong>
    </div>
  );
}

// Cotizaciones con el mismo diseño de Nueva venta: buscador y tabla de líneas a la izquierda,
// panel con cliente, validez, observaciones y total a la derecha. Debajo, historial y detalle.
export function CotizacionesPage() {
  const { puede } = useAuth();
  const [editor, abrirEditor] = useState(false);
  const listado = useListado(10, {campo:'id',dir:'desc'});
  const [estado, setEstado] = useState('');
  const [estadoAplicado, aplicarEstado] = useState('');
  const parametros = {...listado.parametros, estado:estadoAplicado};
  const [edicion, editarBorrador] = useState<{ id: number; revision: number }>();
  const lista = useQuery({
    queryKey: ['cotizaciones', parametros],
    queryFn: () => http<Paginado<Documento>>('/cotizaciones/historial'+consulta(parametros)),
  });
  const tienda = useQuery({ queryKey: ['marca-cotizacion'], queryFn: configuracionApi.obtener }).data;
  const [enfocar, reenfocar] = useState(0);
  const [cliente, elegir] = useState<ClienteVenta>(PUBLICO);
  const [lineas, poner] = useState<Linea[]>([]);
  const [dias, plazo] = useState(perfil.diasCotizacion);
  const [nota, anotar] = useState('');
  const [error, avisar] = useState('');
  const [ocupado, esperar] = useState(false);
  const [actual, ver] = useState<number>();
  const [metodo, pagar] = useState('efectivo');
  const [modo, elegirModo] = useModoProductos('cotizaciones.modo', () => reenfocar((n) => n + 1));
  const detalle = useQuery({
    queryKey: ['cotizacion-detalle', actual],
    queryFn: () => http<Documento>('/cotizaciones/historial/'+actual),
    enabled: actual !== undefined,
  });
  const doc = detalle.data;

  const editar = (clave: string, cambio: Partial<Linea>) => poner((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambio } : l)));
  function agregar(l: Linea) {
    reproducirSonido('venta'); // el mismo pitido que en Nueva venta y Compras
    poner((ls) => (ls.some((x) => x.clave === l.clave) ? ls.map((x) => (x.clave === l.clave ? { ...x, cantidad: x.cantidad + 1 } : x)) : [...ls, l]));
    reenfocar((n) => n + 1);
  }
  const agregarProducto = (p: Pick<ProductoVenta | ProductoCatalogo, 'id' | 'descripcion' | 'codigo' | 'precioCentavos' | 'existencia' | 'imagen'>) =>
    agregar({
      clave: 'p' + p.id,
      productoId: p.id,
      descripcion: p.descripcion,
      detalle: p.codigo,
      cantidad: 1,
      precioCentavos: p.precioCentavos,
      precioTexto: '',
      descuento: '',
      existencia: p.existencia,
      imagen: p.imagen,
    });
  function limpiar() {
    poner([]);
    editarBorrador(undefined);
    plazo(perfil.diasCotizacion);
    anotar('');
    elegir(PUBLICO);
    avisar('');
    reenfocar((n) => n + 1);
  }

  async function enviar(ruta: string, body: object) {
    if (ocupado) return;
    esperar(true);
    avisar('');
    try {
      const r = await http<{ id: number }>('/cotizaciones' + ruta, { method: 'POST', body });
      if (!ruta) {
        limpiar();
        listado.setBusqueda('');
        listado.reiniciarPagina();
        abrirEditor(false);
        ver(r.id);
      }
      await lista.refetch();
      if (ruta && actual) await detalle.refetch();
    } catch (e) {
      avisar((e as Error).message);
    } finally {
      esperar(false);
    }
  }
  const calculos = lineas.map(calcular);
  const hayErrores = calculos.some((c) => c.error);
  const total = calculos.reduce((n, c) => n + c.total, 0);
  const descuentos = calculos.reduce((n, c) => n + c.descuento, 0);
  const unidades = lineas.reduce((n, l) => n + l.cantidad, 0);
  function guardar(borrador: boolean) {
    const items = lineas.map((l) => ({
      cantidad: l.cantidad,
      descuento: aMonto(aCentavos(l.descuento) ?? 0),
      ...(l.productoId
        ? { tipo: 'producto', productoId: l.productoId, precioEsperado: aMonto(l.precioCentavos) }
        : { tipo: 'servicio', servicioId: l.servicioId, precio: aMonto(aCentavos(l.precioTexto) ?? 0) }),
    }));
    void enviar('', { items, dias, clienteId: cliente.id, observaciones: nota, borrador, editar: edicion });
  }
  function duplicar(c: Documento, editarlo = false) {
    editarBorrador(editarlo ? { id: c.id, revision: c.revision } : undefined);
    plazo(editarlo ? Math.max(1, Math.round((Date.parse(c.vence) - Date.parse(c.fecha)) / 86400000)) : perfil.diasCotizacion);
    elegir({ id: c.clienteId, nombre: c.nombreCliente, telefono: '' });
    poner(
      c.detalles.map((l) => ({
        clave: l.productoId ? 'p' + l.productoId : 's' + l.servicioId,
        productoId: l.productoId ?? undefined,
        servicioId: l.servicioId ?? undefined,
        descripcion: l.descripcion,
        detalle: l.productoId ? '' : 'Servicio',
        cantidad: l.cantidad,
        precioCentavos: l.precioCentavos,
        precioTexto: l.servicioId ? aMonto(l.precioCentavos) : '',
        descuento: l.descuentoCentavos ? aMonto(l.descuentoCentavos) : '',
        existencia: l.existencia,
      })),
    );
    anotar(c.observaciones);
    ver(undefined);
    avisar('');
    abrirEditor(true);
  }
  const cambiar = (estado: string) => void enviar('/' + actual + '/estado', { estado });
  async function cobrar(d: Documento) {
    const texto = `Se registrará una venta de Bs ${aMonto(d.totalCentavos)} por ${metodo === 'qr' ? 'QR' : 'efectivo'} y la cotización quedará convertida.`;
    if (await notificar.confirmar('¿Cobrar la cotización?', texto, 'Sí, cobrar')) void enviar('/' + d.id + '/venta', { pago: { metodo } });
  }

  return (
    <div className="cotiza">
      <Modal abierto={editor} titulo={edicion ? 'Editar borrador' : 'Nueva cotización'} icono="file-text-o" tamano="full" classNameDialogo="cot-drawer" ocupado={ocupado} onCerrar={async () => {
        if ((lineas.length || nota || cliente.id !== PUBLICO.id || dias !== perfil.diasCotizacion) && !(await notificar.confirmar('¿Cerrar la cotización?', 'Se perderán los cambios sin guardar.', 'Descartar'))) return;
        limpiar();
        abrirEditor(false);
      }}>
      <div className="cotiza"><div className="row pantalla-venta sel-layout">
        <div className="col-xs-12 col-md-7">
          <Widget
            titulo={modo === 'catalogo' ? 'Catálogo de productos' : 'Buscar productos'}
            icono={modo === 'catalogo' ? 'th-large' : 'search'}
            sinRelleno
            acciones={
              <BotonesModo modo={modo} onElegir={elegirModo} />
            }
          >
            <div className="padding-buscador">
              {modo === 'catalogo' ? (
                <CatalogoProductos onAgregar={agregarProducto} enCotizacion={new Map(lineas.filter((l) => l.productoId).map((l) => [l.productoId!, l.cantidad]))} />
              ) : (
                <>
                  <BuscadorProductos origen="cotizaciones" conEmpaques={false} enfocar={enfocar} onAgregar={agregarProducto} />
                  <p className="sel-ayuda-buscador">
                    <i className="ace-icon fa fa-lightbulb-o" aria-hidden="true" /> Escribe el código, el nombre, el número de parte o el vehículo y presiona Enter. Para mirar las
                    piezas con foto, cambia a <strong>Catálogo</strong>.
                  </p>
                </>
              )}
              {perfil.servicios && (
                <ServiciosRapidos
                  onAgregar={(s) =>
                    agregar({
                      clave: 's' + s.id,
                      servicioId: s.id,
                      descripcion: s.nombre,
                      detalle: 'Servicio',
                      cantidad: 1,
                      precioCentavos: s.precioCentavos,
                      precioTexto: s.precioCentavos > 0 ? aMonto(s.precioCentavos) : '',
                      descuento: '',
                    })
                  }
                />
              )}
            </div>
          </Widget>
          <BarraSeleccionMovil items={lineas.length} total={total} texto="Ver cotización" />
        </div>

        <div className="col-xs-12 col-md-5">
          <div className="sel-panel">
            <Widget
              titulo={edicion ? 'Editar ' + numero(edicion.id) : 'Nueva cotización'}
              icono="file-text"
              className="widget-cobro widget-cotizacion sel-widget"
              sinRelleno

            >
              <div className="sel-seccion sel-cliente">
                <label className="cobro-etiqueta" htmlFor="cliente-venta">
                  <i className="ace-icon fa fa-user" aria-hidden="true" /> Cliente
                </label>
                <div className="sel-cliente-campo">
                  <SelectorCliente origen="cotizaciones" cliente={cliente} onCambiar={elegir} />
                </div>
              </div>

              <ItemsSeleccionados
                filas={lineas.map((l, i) => ({
                  clave: l.clave,
                  nombre: l.descripcion,
                  imagen: l.imagen,
                  icono: l.servicioId ? 'wrench' : iconoProducto(),
                  detalle: (
                    <>
                      {l.detalle && <>{l.detalle} · </>}
                      {l.servicioId ? (
                        <PrecioEnFila
                          nombre={l.descripcion}
                          valor={l.precioTexto}
                          error={calculos[i].error === 'Ingresa el precio'}
                          onCambiar={(v) => editar(l.clave, { precioTexto: v })}
                        />
                      ) : (
                        <>Bs {aMonto(l.precioCentavos)} c/u</>
                      )}
                    </>
                  ),
                  extra: <AvisoStock l={l} />,
                  cantidad: l.cantidad,
                  descuento: l.descuento,
                  total: calculos[i].total,
                  error: calculos[i].error,
                }))}
                onCantidad={(clave, cantidad) => editar(clave, { cantidad })}
                onDescuento={(clave, descuento) => editar(clave, { descuento })}
                onQuitar={(clave) => poner((ls) => ls.filter((x) => x.clave !== clave))}
                ayudaVacio={<>Elígelos del {modo === 'catalogo' ? 'catálogo' : 'buscador'} de la izquierda.</>}
              />
              <TotalesSeleccion unidades={unidades} subtotal={total + descuentos} descuentos={descuentos} total={total} etiquetaTotal="Total cotizado"
              />

              <div className="sel-seccion cot-condiciones">
                <div className="cot-validez">
                  <label className="cobro-etiqueta" htmlFor="validez-cotizacion">
                    <i className="ace-icon fa fa-calendar" aria-hidden="true" /> Validez
                  </label>
                  <div className="input-group input-group-sm">
                    <input
                      id="validez-cotizacion"
                      className="form-control text-right"
                      type="number"
                      min="1"
                      max="365"
                      value={dias}
                      onChange={(e) => plazo(+e.target.value)}
                    />
                    <span className="input-group-addon">días</span>
                  </div>
                </div>
                <div className="cot-nota">
                  <label className="cobro-etiqueta" htmlFor="nota-cotizacion">
                    <i className="ace-icon fa fa-pencil" aria-hidden="true" /> Observaciones
                  </label>
                  <textarea
                    id="nota-cotizacion"
                    className="form-control input-sm"
                    rows={1}
                    maxLength={500}
                    placeholder="Condiciones, tiempo de entrega…"
                    value={nota}
                    onChange={(e) => anotar(e.target.value)}
                  />
                </div>
              </div>

              <div className="sel-seccion cot-acciones-panel">
                <AlertaStock lineas={lineas} texto="No hay stock suficiente de:" />
                {error && !doc && (
                  <div role="alert" className="alert alert-danger alerta-compacta">
                    {error}
                  </div>
                )}
                <div className="cot-botones">
                  <Tooltip texto={edicion ? 'Cancelar la edición' : 'Vaciar: quitar todos los ítems'}>
                    <button type="button" className="btn btn-danger btn-vaciar-accion" aria-label={edicion ? 'Cancelar la edición' : 'Vaciar: quitar todos los ítems'}
                      disabled={!lineas.length && !edicion} onClick={limpiar}>
                      <i className={`ace-icon fa fa-${edicion ? 'times' : 'trash-o'}`} aria-hidden="true" />
                    </button>
                  </Tooltip>
                  <button
                    type="button"
                    className="btn btn-white btn-default btn-borrador"
                    disabled={ocupado || !lineas.length || hayErrores}
                    onClick={() => guardar(true)}
                  >
                    <i className="ace-icon fa fa-floppy-o" aria-hidden="true" /> Borrador
                  </button>
                  <button
                    type="button"
                    className="btn btn-success btn-cobrar"
                    disabled={ocupado || !lineas.length || hayErrores}
                    onClick={() => guardar(false)}
                  >
                    {ocupado ? (
                      <>
                        <i className="ace-icon fa fa-spinner fa-spin" aria-hidden="true" /> Guardando…
                      </>
                    ) : (
                      <>
                        <i className="ace-icon fa fa-check" aria-hidden="true" /> Emitir cotización
                      </>
                    )}
                  </button>
                </div>
              </div>
            </Widget>
          </div>
        </div>
      </div>

      </div></Modal>
      <div className="row">
        <div className="col-xs-12 cot-historial">
          <Widget titulo="Historial" acciones={<button className="btn btn-xs btn-primary" onClick={() => { limpiar(); abrirEditor(true); }}><i className="ace-icon fa fa-plus" /> Nueva cotización</button>} icono="history" sinRelleno cargando={lista.isFetching && !lista.data}>
            <BarraFiltros busqueda={listado.busqueda} onBuscar={listado.setBusqueda} onConsultar={() => { aplicarEstado(estado); listado.reiniciarPagina(); }}
              hayCambios={estado !== estadoAplicado} archivo="cotizaciones" tituloExportacion="Historial de cotizaciones"
              exportar={formato => exportar('/cotizaciones/exportar', formato, parametros)}>
              <CampoFiltro etiqueta="Estado" id="cot-estado"><select id="cot-estado" className="form-control input-sm" value={estado} onChange={e=>setEstado(e.target.value)}>
                <option value="">Todos</option>{Object.keys(ESTADOS).map(e=><option key={e}>{e}</option>)}
              </select></CampoFiltro>
            </BarraFiltros>
            <TablaPaginada resultado={lista.data} error={lista.error} cargando={lista.isFetching} claveFila={c=>c.id}
              busqueda={listado.busqueda} onBuscar={listado.setBusqueda} ocultarBuscador porPagina={parametros.porPagina}
              onCambiarPorPagina={listado.setPorPagina} onCambiarPagina={listado.setPagina} orden={listado.orden} onOrdenar={listado.ordenar}
              columnas={[
                {titulo:'Número',orden:'id',celda:c=><button className="btn-enlace" onClick={()=>{avisar('');ver(c.id);}}>{numero(c.id)}</button>},
                {titulo:'Cliente',orden:'cliente',celda:c=>c.nombreCliente},
                {titulo:'Fecha',orden:'fecha',celda:c=>fecha(c.fecha)},
                {titulo:'Estado',celda:c=><span className={`label label-sm ${ESTADOS[c.estado] ?? 'label-default'}`}>{c.estado}</span>},
                {titulo:'Total Bs',orden:'total',className:'text-right',celda:c=>aMonto(c.totalCentavos)},
                {titulo:'Acciones',className:'col-acciones',celda:c=><BotonesFila nombre={numero(c.id)} onVer={()=>{avisar('');ver(c.id);}} onEditar={c.estado==='BORRADOR'?()=>duplicar(c,true):undefined}>
                  <BotonIcono icono="copy" titulo="Duplicar" etiqueta={'Duplicar '+numero(c.id)} onClick={()=>duplicar(c)} />
                </BotonesFila>}
              ]} />
            {actual && detalle.isError && <div role="alert" className="alert alert-danger">No se pudo cargar la cotización. <button onClick={()=>void detalle.refetch()}>Reintentar</button></div>}
          </Widget>
        </div>

        {doc && (
          <Modal abierto titulo={'Cotización ' + numero(doc.id)} icono="file-text" tamano="lg" ocupado={ocupado} onCerrar={() => ver(undefined)}>
            <div className="cotiza detalle-cot"><div className="widget-main">
              <article className="cot-papel">
                <header className="cot-encabezado">
                  {tienda?.logo && <img src={tienda.logo} alt="" height={48} />}
                  <div className="cot-tienda">
                    <h4>{tienda?.nombre}</h4>
                    <small>
                      {tienda?.direccion} · {tienda?.telefono}
                    </small>
                  </div>
                  <div className="text-right">
                    <strong>COTIZACIÓN</strong><h4>{numero(doc.id)}</h4>
                    <span className={`label ${ESTADOS[doc.estado] ?? 'label-default'}`}>{doc.estado}</span>
                  </div>
                </header>
                <dl className="dl-horizontal cot-datos">
                  <dt>Cliente</dt>
                  <dd>{doc.nombreCliente}</dd>
                  <dt>Atendido por</dt><dd>{doc.usuario?.nombre ?? "—"}</dd>
                  <dt>Moneda</dt><dd>Bolivianos (Bs)</dd>
                  <dt>Emisión</dt>
                  <dd>{fecha(doc.fecha)}</dd>
                  <dt>Válida hasta</dt>
                  <dd>{fecha(doc.vence)}</dd>
                </dl>
                <table className="table table-condensed table-striped table-bordered">
                  <thead>
                    <tr>
                      <th>Código</th><th>Descripción</th>
                      <th className="text-center">Cant.</th>
                      <th className="text-right">Precio</th>
                      <th className="text-right">Desc.</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doc.detalles.map((l, i) => (
                      <tr key={i}>
                        <td>{l.codigo ?? "—"}</td><td>
                          {l.descripcion}{' '}
                          {ABIERTAS.includes(doc.estado) && (
                            <span className="hidden-print">
                              <AvisoStock l={l} />
                            </span>
                          )}
                        </td>
                        <td className="text-center">{l.cantidad}</td>
                        <td className="text-right">{aMonto(l.precioCentavos)}</td>
                        <td className="text-right">{aMonto(l.descuentoCentavos)}</td>
                        <td className="text-right">{aMonto(netoGuardado(l))}</td>
                        
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="cot-resumen-papel">
                  <div><strong>Observaciones</strong><p>{doc.observaciones || '—'}</p></div>
                  <table><tbody>
                    <tr><th>Subtotal</th><td>{aMonto(doc.detalles.reduce((s, l) => s + l.precioCentavos * l.cantidad, 0))}</td></tr>
                    <tr><th>Descuento</th><td>{aMonto(doc.detalles.reduce((s, l) => s + l.descuentoCentavos, 0))}</td></tr>
                    <tr><th>Total Bs</th><td><strong>{aMonto(doc.totalCentavos)}</strong></td></tr>
                  </tbody></table>
                </div>
                <p>Esta cotización tiene una validez de {Math.round((Date.parse(doc.vence) - Date.parse(doc.fecha)) / 86400000)} {Math.round((Date.parse(doc.vence) - Date.parse(doc.fecha)) / 86400000) === 1 ? 'día' : 'días'}.</p>
              </article>
              <p className="small text-muted">
                <i className="ace-icon fa fa-clock-o" aria-hidden="true" /> {doc.historial.map((h) => fecha(h.fecha) + ' ' + h.estado).join(' · ')}
                {doc.ventaId && <> · Venta N.º {doc.ventaId}</>}
              </p>
              {['PENDIENTE', 'APROBADA'].includes(doc.estado) && (
                <AlertaStock lineas={doc.detalles} texto="Hoy no alcanza el stock para cobrar esta cotización:" />
              )}
              {error && (
                <div role="alert" className="alert alert-danger alerta-compacta">
                  {error}
                </div>
              )}
              <div className="cot-acciones">
                <button className="btn btn-sm btn-white btn-default" onClick={() => window.print()}>
                  <i className="ace-icon fa fa-print" aria-hidden="true" /> Imprimir / PDF
                </button>
                <a
                  className="btn btn-sm btn-white btn-success"
                  target="_blank"
                  rel="noreferrer"
                  href={
                    'https://wa.me/?text=' +
                    encodeURIComponent(
                      [
                        tienda?.nombre,
                        numero(doc.id) + ' · ' + doc.estado,
                        doc.nombreCliente,
                        ...doc.detalles.map((l) => l.cantidad + ' × ' + l.descripcion + ' Bs ' + aMonto(netoGuardado(l))),
                        'Total Bs ' + aMonto(doc.totalCentavos),
                        'Válida hasta ' + fecha(doc.vence),
                        doc.observaciones,
                      ].join('\n'),
                    )
                  }
                >
                  <i className="ace-icon fa fa-whatsapp" aria-hidden="true" /> WhatsApp
                </a>
                <button className="btn btn-sm btn-white btn-default" disabled={!!lineas.length || !!edicion} onClick={() => duplicar(doc)}>
                  <i className="ace-icon fa fa-copy" aria-hidden="true" /> Duplicar
                </button>
                {doc.estado === 'BORRADOR' && (
                  <button className="btn btn-sm btn-white btn-primary" disabled={ocupado || !!lineas.length || !!edicion} onClick={() => duplicar(doc, true)}>
                    <i className="ace-icon fa fa-pencil" aria-hidden="true" /> Editar borrador
                  </button>
                )}
                {doc.estado === 'PENDIENTE' && (
                  <>
                    <button className="btn btn-sm btn-white btn-info" disabled={ocupado} onClick={() => cambiar('APROBADA')}>
                      <i className="ace-icon fa fa-thumbs-o-up" aria-hidden="true" /> Aprobar
                    </button>
                    <button className="btn btn-sm btn-white btn-warning" disabled={ocupado} onClick={() => cambiar('RECHAZADA')}>
                      <i className="ace-icon fa fa-thumbs-o-down" aria-hidden="true" /> Rechazar
                    </button>
                  </>
                )}
                {ABIERTAS.includes(doc.estado) && (
                  <button className="btn btn-sm btn-white btn-danger" disabled={ocupado} onClick={() => cambiar('ANULADA')}>
                    <i className="ace-icon fa fa-ban" aria-hidden="true" /> Anular
                  </button>
                )}
              </div>
              {doc.estado === 'APROBADA' && puede('nueva_venta') && (
                <div className="cot-cobro panel-cobro">
                  <div className="metodos-cobro" role="group" aria-label="Forma de pago">
                    {METODOS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className={`metodo-cobro${metodo === m.id ? ' activo' : ''}`}
                        aria-pressed={metodo === m.id}
                        onClick={() => pagar(m.id)}
                      >
                        <i className={`ace-icon fa fa-${m.icono}`} aria-hidden="true" /> {m.texto}
                        {metodo === m.id && <i className="ace-icon fa fa-check-circle metodo-cobro-marca" aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                  <button className="btn btn-success btn-block btn-cobrar" disabled={ocupado} onClick={() => void cobrar(doc)}>
                    <i className="ace-icon fa fa-check" aria-hidden="true" /> Cobrar Bs {aMonto(doc.totalCentavos)} y convertir en venta
                  </button>
                </div>
              )}
            </div></div>
          </Modal>
        )}
      </div>
    </div>
  );
}
