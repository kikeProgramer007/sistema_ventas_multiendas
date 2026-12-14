import { useCallback, useEffect, useReducer, useState } from 'react';
import { ApiError } from '@/shared/api/http';
import { ventasApi } from './api';
import { notificar } from '@/shared/utils/notificar';
import { Tooltip } from '@/shared/components/Tooltip';
import { Widget } from '@/shared/components/Widget';
import { BuscadorProductos } from './BuscadorProductos';
import { CarritoTabla } from './CarritoTabla';
import { PanelCobro } from './PanelCobro';
import {perfil} from '@/features/tienda/perfil';
import { ServiciosRapidos } from './ServiciosRapidos';
import { VentaExitosaModal } from './VentaExitosaModal';
import { aPayload, alcanza, calcularTotales, carritoReducer, repartirPago } from './carrito';
import { AbrirCajaModal, BarraTurno, TicketCajaModal } from '@/features/caja/TurnoCaja';
import { turnoKeys, useTurnoActual, type TurnoCaja } from '@/features/caja/turnos';
import { useQueryClient } from '@tanstack/react-query';
import { aCentavos } from './dinero';
import { useRegistrarVenta } from './hooks';
import type { ClienteVenta, MetodoPago, ProductoVenta, VentaRegistrada } from './types';
import { reproducirSonido } from '@/shared/utils/sonidos';
import { nombreEmpaque } from '@/features/productos/empaques';

const PUBLICO_GENERAL: ClienteVenta = { id: 1, nombre: 'Público general', telefono: '' };

// Pantalla de caja: buscar/escanear productos, armar el carrito y cobrar.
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
    if (lineas.length === 0 || totales.hayErrores || registrar.isPending) return;
    const reparto = repartirPago(totales.total, metodo, montoQr);
    if (reparto.error) return;
    const recibidoCentavos = reparto.efectivo > 0 && recibido.trim() ? aCentavos(recibido) : null;
    if (recibidoCentavos !== null && recibidoCentavos < reparto.efectivo) return;
    try {
      const venta = await registrar.mutateAsync(aPayload(lineas, cliente.id, { metodo, qr: reparto.qr, recibido: recibidoCentavos }));
      setVentaHecha(venta);
    } catch (error) {
      // Cambió un precio (u otra caja vendió el stock): traer datos frescos de los productos del carrito.
      if (error instanceof ApiError && error.codigo === 'CAJA_CERRADA') {
        // La caja se cerró (ej: desde otra pestaña): pedir abrirla otra vez, sin perder el carrito.
        queryClient.setQueryData(turnoKeys.actual, null);
      } else if (error instanceof ApiError && error.status === 409) void refrescarCarrito();
      notificar.error(error);
    }
  }, [lineas, totales, recibido, cliente.id, registrar, metodo, montoQr, refrescarCarrito, queryClient]);

  // Atajos de teclado: F9 cobra; Enter en la confirmación empieza otra venta.
  useEffect(() => {
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        if (!ventaHecha) void cobrar();
      }
      if (e.key === 'Enter' && ventaHecha && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        reiniciar();
      }
    };
    window.addEventListener('keydown', alTecla);
    return () => window.removeEventListener('keydown', alTecla);
  }, [cobrar, reiniciar, ventaHecha]);

  const agregarProducto = (producto: ProductoVenta, porTira = false) => {
    if (!alcanza(producto, lineas, porTira)) {
      if (porTira && alcanza(producto, lineas, false)) {
        notificar.info(`No alcanza para un ${nombreEmpaque(producto.empaque).toLowerCase()} de "${producto.descripcion}": se agregó por unidad`);
        agregarProducto(producto, false);
        return;
      }
      notificar.error(producto.existencia <= 0 ? `"${producto.descripcion}" no tiene stock` : `Ya agregaste todo el stock de "${producto.descripcion}"`);
      return;
    }
    despachar({ tipo: 'agregarProducto', producto, porTira });
    reproducirSonido('venta');
  };

  const vaciar = async () => {
    if (await notificar.confirmar('¿Vaciar la venta?', 'Se quitarán todos los productos del carrito.', 'Sí, vaciar')) reiniciar();
  };

  const sinCaja = turno.isSuccess && !turno.data && !cierre;

  return (
    <>
      {turno.data && <BarraTurno turno={turno.data} onCerrada={(t) => { setCierre(t); reiniciar(); }} />}
    <div className="row pantalla-venta">
      <div className="col-xs-12 col-md-8">
        <Widget
          titulo={`Detalle de la venta${lineas.length ? ` (${lineas.length})` : ''}`}
          icono="shopping-cart"
          tituloCentro="Nueva venta"
          sinRelleno
          acciones={
            <Tooltip texto="Vaciar la tabla">
              <button
                type="button"
                className="btn btn-xs btn-white btn-danger btn-vaciar"
                disabled={lineas.length === 0 || registrar.isPending}
                onClick={() => void vaciar()}
              >
                <i className="ace-icon fa fa-trash-o" aria-hidden="true" /> Vaciar
              </button>
            </Tooltip>
          }
        >
          <div className="padding-buscador">
            <BuscadorProductos onAgregar={agregarProducto} enfocar={enfocar} />
            {perfil.servicios&&<ServiciosRapidos
              onAgregar={(s) => {
                despachar({ tipo: 'agregarServicio', servicio: { id: s.id, nombre: s.nombre, icono: s.icono }, precio: s.precioCentavos > 0 ? s.precio : '' });
                reproducirSonido('venta');
              }}
            />}
          </div>
          <CarritoTabla lineas={lineas} despachar={despachar} />
        </Widget>
      </div>
      <div className="col-xs-12 col-md-4">
        <Widget titulo="Cobro" icono="money" className="widget-cobro">
          <PanelCobro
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
          />
        </Widget>
      </div>

      {ventaHecha && <VentaExitosaModal venta={ventaHecha} onNuevaVenta={reiniciar} />}
      {sinCaja && <AbrirCajaModal />}
      {cierre && <TicketCajaModal turno={cierre} onCerrar={() => setCierre(null)} />}
    </div>
    </>
  );
}
