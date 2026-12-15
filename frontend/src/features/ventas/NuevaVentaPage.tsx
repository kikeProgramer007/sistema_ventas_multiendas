import { Modal } from '@/shared/components/Modal';
import './cobro-modal.css';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { ApiError } from '@/shared/api/http';
import { ventasApi } from './api';
import { notificar } from '@/shared/utils/notificar';
import { Tooltip } from '@/shared/components/Tooltip';
import { Widget } from '@/shared/components/Widget';
import { BuscadorProductos } from './BuscadorProductos';
import { PanelCobro } from './PanelCobro';
import { perfil } from '@/features/tienda/perfil';
import { ServiciosRapidos } from './ServiciosRapidos';
import { VentaExitosaModal } from './VentaExitosaModal';
import {
  aPayload,
  alcanza,
  calcularLinea,
  calcularTotales,
  carritoReducer,
  factor,
  maximoLinea,
  precioLinea,
  repartirPago,
} from './carrito';
import { SinTurno } from '@/features/caja/MovimientosCaja';
import { BarraTurno, TicketCajaModal } from '@/features/caja/TurnoCaja';
import { turnoKeys, useTurnoActual, type TurnoCaja } from '@/features/caja/turnos';
import { useQueryClient } from '@tanstack/react-query';
import { aCentavos } from './dinero';
import { useRegistrarVenta } from './hooks';
import type { ClienteVenta, MetodoPago, ProductoVenta, VentaRegistrada } from './types';
import { reproducirSonido } from '@/shared/utils/sonidos';
import { nombreEmpaque } from '@/features/productos/empaques';
import { iconoProducto } from '@/features/tienda/perfil';
import { CatalogoProductos, type ProductoCatalogo } from '@/features/cotizaciones/CatalogoProductos';
import { SelectorCliente } from './SelectorCliente';
import { SelectorTira } from './SelectorTira';
import { aMonto } from './dinero';
import { BotonesModo, useModoProductos } from './seleccion/ModoProductos';
import { ItemsSeleccionados, PrecioEnFila, type FilaSeleccion } from './seleccion/ItemsSeleccionados';
import { TotalesSeleccion } from './seleccion/TotalesSeleccion';
import { BarraSeleccionMovil } from './seleccion/BarraSeleccionMovil';
import './nueva-venta.css';

const PUBLICO_GENERAL: ClienteVenta = { id: 1, nombre: 'Público general', telefono: '' };

// Pantalla de caja, con el mismo diseño que Cotizaciones: a la izquierda el buscador (escanear o
// escribir y Enter) o el catálogo con fotos; a la derecha los ítems, los totales y el cobro.
export function NuevaVentaPage() {
  const [lineas, despachar] = useReducer(carritoReducer, []);
  const [cliente, setCliente] = useState<ClienteVenta>(PUBLICO_GENERAL);
  const [recibido, setRecibido] = useState('');
  const [metodo, setMetodo] = useState<MetodoPago>('efectivo');
  const [montoQr, setMontoQr] = useState('');
  const [ventaHecha, setVentaHecha] = useState<VentaRegistrada | null>(null);
  const [enfocar, setEnfocar] = useState(0);
  const registrar = useRegistrarVenta();
  const turno = useTurnoActual();
  const [cierre, setCierre] = useState<TurnoCaja | null>(null);
  const queryClient = useQueryClient();
  const totales = calcularTotales(lineas);
  const [cobroAbierto, setCobroAbierto] = useState(false);
  const puedeAbrirCobro = !!turno.data && !turno.isError && !!lineas.length && !totales.hayErrores && !ventaHecha && !registrar.isPending;
  const [modo, elegirModo] = useModoProductos('ventas.modo', () => setEnfocar((n) => n + 1));

  const reiniciar = useCallback(() => {
    despachar({ tipo: 'vaciar' });
    setCliente(PUBLICO_GENERAL);
    setRecibido('');
    setMetodo('efectivo');
    setMontoQr('');
    setVentaHecha(null);
    setEnfocar((n) => n + 1);
  }, []);

  // Trae datos frescos (precio, lotes) de los productos del carrito: se usa si el servidor
  // rechaza la venta porque cambió un precio u otra caja vendió el stock.
  const refrescarCarrito = useCallback(async () => {
    const codigos = [...new Set(lineas.flatMap((l) => (l.tipo === 'producto' ? [l.producto.codigo] : [])))];
    const resultados = await Promise.all(codigos.map((c) => ventasApi.buscarProductos(c).catch(() => [])));
    const frescos = resultados.flatMap((lista, i) => lista.filter((p) => p.codigo === codigos[i]));
    despachar({ tipo: 'actualizarProductos', productos: frescos });
  }, [lineas]);

  const cobrar = useCallback(async () => {
    if (!turno.data || turno.isError || lineas.length === 0 || totales.hayErrores || registrar.isPending) return;
    const reparto = repartirPago(totales.total, metodo, montoQr);
    if (reparto.error) return;
    const recibidoCentavos = reparto.efectivo > 0 && recibido.trim() ? aCentavos(recibido) : null;
    if (recibidoCentavos !== null && recibidoCentavos < reparto.efectivo) return;
    try {
      const venta = await registrar.mutateAsync(aPayload(lineas, cliente.id, { metodo, qr: reparto.qr, recibido: recibidoCentavos }));
      setCobroAbierto(false);
      setVentaHecha(venta);
    } catch (error) {
      // Cambió un precio (u otra caja vendió el stock): traer datos frescos de los productos del carrito.
      if (error instanceof ApiError && error.codigo === 'CAJA_CERRADA') {
        // La caja se cerró (ej: desde otra pestaña): pedir abrirla otra vez, sin perder el carrito.
        setCobroAbierto(false);
        queryClient.setQueryData(turnoKeys.actual, null);
      } else if (error instanceof ApiError && error.status === 409) void refrescarCarrito();
      notificar.error(error);
    }
  }, [turno.data, turno.isError, lineas, totales, recibido, cliente.id, registrar, metodo, montoQr, refrescarCarrito, queryClient]);

  // Atajos de teclado: F9 cobra; Enter en la confirmación empieza otra venta.
  useEffect(() => {
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        if (puedeAbrirCobro && !e.repeat && !document.querySelector('[aria-modal=true], .swal2-container')) setCobroAbierto(true);
      }
      if (e.key === 'Enter' && ventaHecha && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        reiniciar();
      }
    };
    window.addEventListener('keydown', alTecla);
    return () => window.removeEventListener('keydown', alTecla);
  }, [puedeAbrirCobro, reiniciar, ventaHecha]);

  const agregarProducto = (producto: ProductoVenta, porTira = false) => {
    if (!alcanza(producto, lineas, porTira)) {
      if (porTira && alcanza(producto, lineas, false)) {
        notificar.info(
          `No alcanza para un ${nombreEmpaque(producto.empaque).toLowerCase()} de "${producto.descripcion}": se agregó por unidad`,
        );
        agregarProducto(producto, false);
        return;
      }
      notificar.error(
        producto.existencia <= 0 ? `"${producto.descripcion}" no tiene stock` : `Ya agregaste todo el stock de "${producto.descripcion}"`,
      );
      return;
    }
    despachar({ tipo: 'agregarProducto', producto, porTira });
    reproducirSonido('venta');
  };

  // Del catálogo llega la tarjeta: se trae el producto de la caja (precio, empaque y stock al día).
  const agregarDelCatalogo = async (p: ProductoCatalogo) => {
    try {
      const encontrados = await ventasApi.buscarProductos(p.codigo);
      const producto = encontrados.find((x) => x.id === p.id);
      if (producto) agregarProducto(producto);
      else notificar.error(`"${p.descripcion}" ya no está disponible para la venta`);
    } catch (error) {
      notificar.error(error);
    }
  };

  // Unidades de cada producto que ya están en la venta (para la marca en las tarjetas del catálogo).
  const enVenta = new Map<number, number>();
  for (const l of lineas) if (l.tipo === 'producto') enVenta.set(l.producto.id, (enVenta.get(l.producto.id) ?? 0) + l.cantidad * factor(l));

  const filas: FilaSeleccion[] = lineas.map((l) => {
    const calculo = calcularLinea(l);
    if (l.tipo === 'servicio') {
      return {
        clave: l.clave,
        nombre: l.servicio.nombre,
        icono: l.servicio.icono ?? 'stethoscope',
        detalle: (
          <>
            Servicio ·{' '}
            <PrecioEnFila
              nombre={l.servicio.nombre}
              valor={l.precio}
              autoFocus={l.precio === ''}
              error={calculo.error === 'Ingresa el precio' || calculo.error === 'Precio no válido'}
              onCambiar={(precio) => despachar({ tipo: 'precio', clave: l.clave, precio })}
            />
          </>
        ),
        cantidad: l.cantidad,
        max: maximoLinea(l, lineas),
        descuento: l.descuento,
        total: calculo.total,
        error: calculo.error,
      };
    }
    const max = Math.max(1, maximoLinea(l, lineas));
    return {
      clave: l.clave,
      nombre: l.producto.descripcion,
      imagen: l.producto.imagen,
      icono: iconoProducto(),
      detalle: (
        <>
          {l.producto.codigo} · Bs {aMonto(precioLinea(l))} {l.porTira ? `c/${nombreEmpaque(l.producto.empaque).toLowerCase()}` : 'c/u'}
          {l.porTira && <> · = {l.cantidad * l.producto.unidadesPorTira} unid.</>}
        </>
      ),
      extra: (
        <>
          <SelectorTira linea={l} despachar={despachar} />
          {l.cantidad >= max && <small className="text-muted">Máximo en stock</small>}
        </>
      ),
      cantidad: l.cantidad,
      max,
      descuento: l.descuento,
      total: calculo.total,
      error: calculo.error,
    };
  });

  const vaciar = async () => {
    if (await notificar.confirmar('¿Vaciar la venta?', 'Se quitarán todos los productos del carrito.', 'Sí, vaciar')) reiniciar();
  };

  if (cierre) return <TicketCajaModal turno={cierre} onCerrar={() => setCierre(null)} />;
  if (!turno.data || turno.isError) return <SinTurno turno={turno} solicitarApertura />;

  return (
    <>
      {turno.data && (
        <BarraTurno
          turno={turno.data}
          onCerrada={(t) => {
            setCierre(t);
            reiniciar();
          }}
        />
      )}
      <div className="row pantalla-venta sel-layout nueva-venta">
        <div className="col-xs-12 col-md-7">
          <Widget
            titulo={modo === 'catalogo' ? 'Catálogo de productos' : 'Buscar productos'}
            icono={modo === 'catalogo' ? 'th-large' : 'search'}
            sinRelleno
            acciones={<BotonesModo modo={modo} onElegir={elegirModo} />}
          >
            <div className="padding-buscador">
              {modo === 'catalogo' ? (
                <CatalogoProductos origen="ventas" onAgregar={(p) => void agregarDelCatalogo(p)} enCotizacion={enVenta} />
              ) : (
                <>
                  <BuscadorProductos onAgregar={agregarProducto} enfocar={enfocar} />
                  <p className="sel-ayuda-buscador">
                    <i className="ace-icon fa fa-lightbulb-o" aria-hidden="true" /> Escanea el código de barras o escribe y presiona Enter.
                    Para mirar los productos con foto, cambia a <strong>Catálogo</strong>.
                  </p>
                </>
              )}
              {perfil.servicios && (
                <ServiciosRapidos
                  onAgregar={(s) => {
                    despachar({
                      tipo: 'agregarServicio',
                      servicio: { id: s.id, nombre: s.nombre, icono: s.icono },
                      precio: s.precioCentavos > 0 ? s.precio : '',
                    });
                    reproducirSonido('venta');
                  }}
                />
              )}
            </div>
          </Widget>
          <BarraSeleccionMovil items={lineas.length} total={totales.total} texto="Ver venta y cobrar" />
        </div>
        <div className="col-xs-12 col-md-5">
          <div className="sel-panel">
            <Widget titulo="Nueva venta" icono="shopping-cart" className="widget-cobro sel-widget" sinRelleno>
              <div className="sel-seccion sel-cliente">
                <label className="cobro-etiqueta" htmlFor="cliente-venta">
                  <i className="ace-icon fa fa-user" aria-hidden="true" /> Cliente
                </label>
                <div className="sel-cliente-campo">
                  <SelectorCliente cliente={cliente} onCambiar={setCliente} />
                </div>
              </div>
              <ItemsSeleccionados
                filas={filas}
                onCantidad={(clave, cantidad) => despachar({ tipo: 'cantidad', clave, cantidad })}
                onDescuento={(clave, descuento) => despachar({ tipo: 'descuento', clave, descuento })}
                onQuitar={(clave) => despachar({ tipo: 'quitar', clave })}
                ayudaVacio={<>Escanéalos o elígelos del {modo === 'catalogo' ? 'catálogo' : 'buscador'} de la izquierda.</>}
              />
              <TotalesSeleccion
                unidades={totales.unidades}
                subtotal={totales.subtotal}
                descuentos={totales.descuentos}
                total={totales.total}
                servicios={perfil.servicios ? totales.servicios : undefined}
                etiquetaTotal="Total a cobrar"
                compacto
              />
              <div className="sel-seccion venta-abrir-cobro">
                <Tooltip texto="Vaciar: quitar todos los ítems">
                  <button
                    type="button"
                    className="btn btn-danger btn-vaciar-accion"
                    aria-label="Vaciar: quitar todos los ítems"
                    disabled={lineas.length === 0 || registrar.isPending}
                    onClick={() => void vaciar()}
                  >
                    <i className="ace-icon fa fa-trash-o" aria-hidden="true" />
                  </button>
                </Tooltip>
                <button type="button" className="btn btn-success btn-block btn-abrir-cobro" disabled={!puedeAbrirCobro} onClick={() => setCobroAbierto(true)}>
                  <i className="ace-icon fa fa-check" aria-hidden="true" /> Cobrar <kbd>F9</kbd>
                </button>
              </div>
            </Widget>
          </div>
        </div>

        {cobroAbierto && <Modal abierto titulo="Cobrar venta" icono="database" classNameDialogo="venta-modal-cobro"
          ocupado={registrar.isPending} onCerrar={() => setCobroAbierto(false)}>
          <div className="cobro-total"><span>Total a cobrar</span><strong>Bs {aMonto(totales.total)}</strong></div>
          <PanelCobro
                  compacto
                  totales={totales}
                  cliente={cliente}
                  onCambiarCliente={setCliente}
                  metodo={metodo}
                  onCambiarMetodo={setMetodo}
                  montoQr={montoQr}
                  onCambiarQr={setMontoQr}
                  recibido={recibido}
                  onCambiarRecibido={setRecibido}
                  cobrando={registrar.isPending}
                  onCobrar={() => void cobrar()}
                  hayLineas={lineas.length > 0}
                  accionIzquierda={<button type="button" className="btn btn-white btn-default" disabled={registrar.isPending} onClick={() => setCobroAbierto(false)}>← Volver a la venta</button>}
                />
        </Modal>}
        {ventaHecha && <VentaExitosaModal venta={ventaHecha} onNuevaVenta={reiniciar} />}
      </div>
    </>
  );
}
