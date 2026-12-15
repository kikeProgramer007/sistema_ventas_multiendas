import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { iconoProducto, perfil } from '@/features/tienda/perfil';
import { Widget } from '@/shared/components/Widget';
import { Tooltip } from '@/shared/components/Tooltip';
import { ControlCantidad } from '@/shared/components/ControlCantidad';
import { InputMonto } from '@/shared/components/InputMonto';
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
  productoId?: number | null;
  servicioId?: number | null;
  descripcion: string;
  cantidad: number;
  precioCentavos: number;
  descuentoCentavos: number;
  existencia?: number | null;
};
type Documento = {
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
const CLAVE_MODO = 'cotizaciones.modo';
type Modo = 'buscador' | 'catalogo';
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
  const [antes, pagina] = useState<number>();
  const [filtro, filtrarHistorial] = useState('');
  const [edicion, editarBorrador] = useState<{ id: number; revision: number }>();
  const lista = useQuery({
    queryKey: ['cotizaciones', antes, filtro],
    queryFn: () => http<Documento[]>('/cotizaciones?q=' + encodeURIComponent(filtro) + (antes ? '&antes=' + antes : '')),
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
  const [modo, cambiarModo] = useState<Modo>(() => (localStorage.getItem(CLAVE_MODO) === 'catalogo' ? 'catalogo' : 'buscador'));
  const elegirModo = (m: Modo) => {
    localStorage.setItem(CLAVE_MODO, m);
    cambiarModo(m);
    reenfocar((n) => n + 1);
  };
  const doc = lista.data?.find((c) => c.id === actual);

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
        filtrarHistorial('');
        pagina(undefined);
        ver(r.id);
      }
      await lista.refetch();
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
    window.scrollTo(0, 0);
  }
  const cambiar = (estado: string) => void enviar('/' + actual + '/estado', { estado });
  async function cobrar(d: Documento) {
    const texto = `Se registrará una venta de Bs ${aMonto(d.totalCentavos)} por ${metodo === 'qr' ? 'QR' : 'efectivo'} y la cotización quedará convertida.`;
    if (await notificar.confirmar('¿Cobrar la cotización?', texto, 'Sí, cobrar')) void enviar('/' + d.id + '/venta', { pago: { metodo } });
  }

  return (
    <div className="cotiza">
      <div className="row pantalla-venta cot-layout">
        <div className="col-xs-12 col-md-7">
          <Widget
            titulo={modo === 'catalogo' ? 'Catálogo de productos' : 'Buscar productos'}
            icono={modo === 'catalogo' ? 'th-large' : 'search'}
            sinRelleno
            acciones={
              <div className="btn-group modo-cotizacion" role="group" aria-label="Cómo agregar productos">
                {(
                  [
                    { id: 'buscador', texto: 'Buscador', icono: 'search' },
                    { id: 'catalogo', texto: 'Catálogo', icono: 'th-large' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`btn btn-xs ${modo === m.id ? 'btn-primary' : 'btn-white btn-default'}`}
                    aria-pressed={modo === m.id}
                    onClick={() => elegirModo(m.id)}
                  >
                    <i className={`ace-icon fa fa-${m.icono}`} aria-hidden="true" /> {m.texto}
                  </button>
                ))}
              </div>
            }
          >
            <div className="padding-buscador">
              {modo === 'catalogo' ? (
                <CatalogoProductos onAgregar={agregarProducto} enCotizacion={new Map(lineas.filter((l) => l.productoId).map((l) => [l.productoId!, l.cantidad]))} />
              ) : (
                <>
                  <BuscadorProductos origen="cotizaciones" conEmpaques={false} enfocar={enfocar} onAgregar={agregarProducto} />
                  <p className="cot-ayuda-buscador">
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
        </div>

        <div className="col-xs-12 col-md-5">
          <div className="cot-panel">
            <Widget
              titulo={edicion ? 'Editar ' + numero(edicion.id) : 'Nueva cotización'}
              icono="file-text"
              className="widget-cobro widget-cotizacion"
              sinRelleno
              acciones={
                <Tooltip texto={edicion ? 'Cancelar la edición' : 'Quitar todos los ítems'} posicion="left">
                  <button type="button" className="btn btn-xs btn-white btn-danger btn-vaciar" disabled={!lineas.length && !edicion} onClick={limpiar}>
                    <i className={`ace-icon fa fa-${edicion ? 'times' : 'trash-o'}`} aria-hidden="true" /> {edicion ? 'Cancelar' : 'Vaciar'}
                  </button>
                </Tooltip>
              }
            >
              <div className="cot-seccion cot-cliente">
                <span className="cobro-etiqueta">
                  <i className="ace-icon fa fa-user" aria-hidden="true" /> Cliente
                </span>
                <SelectorCliente origen="cotizaciones" cliente={cliente} onCambiar={elegir} />
              </div>

              <div className="cot-items-titulo">
                <span>
                  <i className="ace-icon fa fa-list-ul" aria-hidden="true" /> Ítems seleccionados
                </span>
                <span className="badge badge-info">{lineas.length}</span>
              </div>
              {lineas.length === 0 ? (
                <div className="cot-items-vacio">
                  <i className="ace-icon fa fa-shopping-basket" aria-hidden="true" />
                  <p>Aún no agregaste productos.</p>
                  <small>Elígelos del {modo === 'catalogo' ? 'catálogo' : 'buscador'} de la izquierda.</small>
                </div>
              ) : (
                <div className="cot-items">
                  <table className="table table-condensed tabla-cot-items">
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th className="text-center">Cant.</th>
                        <th className="text-right">Desc.</th>
                        <th className="text-right">Total</th>
                        <th>
                          <span className="sr-only">Quitar</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineas.map((l, i) => {
                        const c = calculos[i];
                        const errorPrecio = c.error === 'Ingresa el precio';
                        return (
                          <tr key={l.clave} className={c.error ? 'cot-item-error' : undefined}>
                            <td className="cot-item-producto">
                              <span className="cot-item-foto" aria-hidden="true">
                                {l.imagen ? <img src={l.imagen} alt="" /> : <i className={`ace-icon fa fa-${l.servicioId ? 'wrench' : iconoProducto()}`} />}
                              </span>
                              <span className="cot-item-texto">
                                <strong title={l.descripcion}>{l.descripcion}</strong>
                                <small>
                                  {l.detalle && <>{l.detalle} · </>}
                                  {l.servicioId ? (
                                    <InputMonto
                                      className={`form-control input-sm text-right cot-item-precio${errorPrecio ? ' has-error' : ''}`}
                                      placeholder="Precio"
                                      aria-label={`Precio de ${l.descripcion}`}
                                      value={l.precioTexto}
                                      onChange={(e) => editar(l.clave, { precioTexto: e.target.value })}
                                    />
                                  ) : (
                                    <>Bs {aMonto(l.precioCentavos)} c/u</>
                                  )}
                                </small>
                                <AvisoStock l={l} />
                                {c.error && <small className="text-danger">{c.error}</small>}
                              </span>
                            </td>
                            <td className="text-center">
                              <ControlCantidad
                                valor={l.cantidad}
                                etiqueta={`Cantidad de ${l.descripcion}`}
                                onCambiar={(v) => v !== '' && editar(l.clave, { cantidad: v })}
                              />
                            </td>
                            <td className="text-right">
                              <InputMonto
                                className="form-control input-sm text-right cot-item-descuento"
                                placeholder="0.00"
                                aria-label={`Descuento de ${l.descripcion}`}
                                value={l.descuento}
                                onChange={(e) => editar(l.clave, { descuento: e.target.value })}
                              />
                            </td>
                            <td className="text-right cot-item-total">{aMonto(c.total)}</td>
                            <td className="text-center">
                              <Tooltip texto="Quitar" posicion="left" tono="error">
                                <button
                                  type="button"
                                  className="btn-icono red"
                                  aria-label={`Quitar ${l.descripcion}`}
                                  onClick={() => poner((ls) => ls.filter((x) => x.clave !== l.clave))}
                                >
                                  <i className="ace-icon fa fa-trash-o" aria-hidden="true" />
                                </button>
                              </Tooltip>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <dl className="cot-totales">
                <div>
                  <dt>Total ítems</dt>
                  <dd>
                    {unidades} {unidades === 1 ? 'unidad' : 'unidades'}
                  </dd>
                </div>
                <div>
                  <dt>Subtotal</dt>
                  <dd>Bs {aMonto(total + descuentos)}</dd>
                </div>
                <div className={descuentos > 0 ? 'cot-descuento' : undefined}>
                  <dt>Descuentos</dt>
                  <dd>{descuentos > 0 ? `− Bs ${aMonto(descuentos)}` : 'Bs 0.00'}</dd>
                </div>
                <div className="cot-total">
                  <dt>Total cotizado</dt>
                  <dd>Bs {aMonto(total)}</dd>
                </div>
              </dl>

              <div className="cot-seccion cot-condiciones">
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

              <div className="cot-seccion cot-acciones-panel">
                <AlertaStock lineas={lineas} texto="No hay stock suficiente de:" />
                {error && !doc && (
                  <div role="alert" className="alert alert-danger alerta-compacta">
                    {error}
                  </div>
                )}
                <div className="cot-botones">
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

      <div className="row">
        <div className={doc ? 'col-xs-12 col-lg-5 cot-historial' : 'col-xs-12 cot-historial'}>
          <Widget titulo="Historial" icono="history" sinRelleno cargando={lista.isFetching && !lista.data}>
            <div className="padding-buscador">
              <span className="input-icon block">
                <input
                  className="form-control"
                  value={filtro}
                  aria-label="Buscar cotización"
                  onChange={(e) => {
                    filtrarHistorial(e.target.value);
                    pagina(undefined);
                  }}
                  placeholder="Buscar número, cliente o producto"
                />
                <i className="ace-icon fa fa-search" aria-hidden="true" />
              </span>
            </div>
            {lista.error && <div className="alert alert-danger alerta-compacta">No se pudo cargar el historial</div>}
            {lista.data?.length === 0 ? (
              <div className="carrito-vacio">
                <i className="ace-icon fa fa-history" aria-hidden="true" />
                <p>Sin cotizaciones</p>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-condensed table-hover tabla-historial-cot">
                  <thead>
                    <tr>
                      <th>Número</th>
                      <th>Cliente</th>
                      <th className="hidden-xs">Fecha</th>
                      <th className="text-center">Estado</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.data?.map((c) => (
                      <tr
                        key={c.id}
                        className={actual === c.id ? 'active' : undefined}
                        tabIndex={0}
                        aria-selected={actual === c.id}
                        onClick={() => {
                          ver(c.id);
                          avisar('');
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && ver(c.id)}
                      >
                        <td className="nowrap">
                          <strong>{numero(c.id)}</strong>
                        </td>
                        <td>{c.nombreCliente}</td>
                        <td className="hidden-xs">{fecha(c.fecha)}</td>
                        <td className="text-center">
                          <span className={`label label-sm ${ESTADOS[c.estado] ?? 'label-default'}`}>{c.estado}</span>
                        </td>
                        <td className="text-right nowrap">Bs {aMonto(c.totalCentavos)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {(antes || lista.data?.length === 40) && (
              <div className="padding-8 text-right">
                {antes && (
                  <button className="btn btn-xs btn-white btn-default" onClick={() => pagina(undefined)}>
                    <i className="ace-icon fa fa-angle-double-left" aria-hidden="true" /> Volver al inicio
                  </button>
                )}{' '}
                {lista.data?.length === 40 && (
                  <button className="btn btn-xs btn-white btn-default" onClick={() => pagina(lista.data?.at(-1)?.id)}>
                    Anteriores <i className="ace-icon fa fa-angle-right" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </Widget>
        </div>

        {doc && (
          <div className="col-xs-12 col-lg-7">
            <Widget
              className="detalle-cot"
              titulo={'Cotización ' + numero(doc.id)}
              icono="file-text"
              acciones={
                <button type="button" className="btn btn-xs btn-white btn-default" aria-label="Cerrar detalle" onClick={() => ver(undefined)}>
                  <i className="ace-icon fa fa-times" aria-hidden="true" />
                </button>
              }
            >
              <article>
                <header className="cot-encabezado">
                  {tienda?.logo && <img src={tienda.logo} alt="" height={48} />}
                  <div className="cot-tienda">
                    <h4>{tienda?.nombre}</h4>
                    <small>
                      {tienda?.direccion} · {tienda?.telefono}
                    </small>
                  </div>
                  <div className="text-right">
                    <h4>{numero(doc.id)}</h4>
                    <span className={`label ${ESTADOS[doc.estado] ?? 'label-default'}`}>{doc.estado}</span>
                  </div>
                </header>
                <dl className="dl-horizontal cot-datos">
                  <dt>Cliente</dt>
                  <dd>{doc.nombreCliente}</dd>
                  <dt>Emisión</dt>
                  <dd>{fecha(doc.fecha)}</dd>
                  <dt>Válida hasta</dt>
                  <dd>{fecha(doc.vence)}</dd>
                </dl>
                <table className="table table-condensed table-striped table-bordered">
                  <thead>
                    <tr>
                      <th>Descripción</th>
                      <th className="text-center">Cant.</th>
                      <th className="text-right">Precio</th>
                      <th className="text-right">Desc.</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doc.detalles.map((l, i) => (
                      <tr key={i}>
                        <td>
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
                  <tfoot>
                    <tr>
                      <th colSpan={4} className="text-right">
                        Total
                      </th>
                      <th className="text-right">Bs {aMonto(doc.totalCentavos)}</th>
                    </tr>
                  </tfoot>
                </table>
                {doc.observaciones && <p>{doc.observaciones}</p>}
                <p className="text-muted small">Precios sujetos a disponibilidad. Este documento no reserva stock.</p>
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
            </Widget>
          </div>
        )}
      </div>
    </div>
  );
}
