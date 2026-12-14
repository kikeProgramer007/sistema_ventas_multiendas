import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useListado } from '@/shared/hooks/useListado';
import { useFiltros } from '@/shared/hooks/useFiltros';
import { exportar } from '@/shared/utils/exportar';
import { BarraFiltros, CampoFiltro } from '@/shared/components/BarraFiltros';
import { BotonIcono } from '@/shared/components/BotonesFila';
import { CampoPeriodo } from '@/shared/components/CampoPeriodo';
import { PERIODOS, textoPeriodo, type Periodo } from '@/shared/utils/periodos';
import { Infobox } from '@/shared/components/Infobox';
import { SelectBuscador } from '@/shared/components/SelectBuscador';
import { MultiSelect } from '@/shared/components/MultiSelect';
import { TablaPaginada, type Columna } from '@/shared/components/TablaPaginada';
import { Widget } from '@/shared/components/Widget';
import { DetalleVentaModal } from './DetalleVentaModal';
import { formatearFechaHora, formatearFechaHoraCorta } from './fechas';
import { useVentas } from './hooks';
import { ventasApi } from './api';
import type { EstadoVenta, VentaResumen } from './types';

interface Filtros {
  estado: EstadoVenta;
  metodos: ('efectivo' | 'qr' | 'mixto')[];
  usuarioIds: number[];
  cliente: { id: number; nombre: string } | null;
  periodo: Periodo;
}

export function HistorialVentasPage() {
  const listado = useListado(10, { campo: 'id', dir: 'desc' });
  const filtros = useFiltros<Filtros>({ estado: 'todas', metodos: [], usuarioIds: [], cliente: null, periodo: PERIODOS.hoy() }, listado.reiniciarPagina);
  const [detalle, setDetalle] = useState<number | null>(null);
  const [textoCliente, setTextoCliente] = useState('');

  const vendedores = useQuery({ queryKey: ['ventas', 'vendedores'], queryFn: ventasApi.vendedores, staleTime: 5 * 60_000 });
  const clientes = useQuery({ queryKey: ['ventas', 'clientes', textoCliente], queryFn: ({ signal }) => ventasApi.buscarClientes(textoCliente, signal) });

  const f = filtros.aplicados;
  const parametros = {
    estado: f.estado,
    metodos: f.metodos.join(',') || undefined,
    usuarioIds: f.usuarioIds.join(',') || undefined,
    clienteId: f.cliente?.id,
    desde: f.periodo.desde || undefined,
    hasta: f.periodo.hasta || undefined,
  };
  const consulta = useVentas({ ...listado.parametros, ...parametros });
  const b = filtros.borrador;

  const columnas: Columna<VentaResumen>[] = [
    { titulo: 'N°', orden: 'id', celda: (v) => <span className="codigo-barras">{String(v.id).padStart(6, '0')}</span> },
    {
      titulo: 'Fecha',
      orden: 'fecha',
      celda: (v) => (
        <>
          <span className="hidden-xs">{formatearFechaHora(v.fecha)}</span>
          <span className="visible-xs-inline">{formatearFechaHoraCorta(v.fecha)}</span>
        </>
      ),
    },
    { titulo: 'Cliente', orden: 'cliente', celda: (v) => v.cliente },
    { titulo: 'Atendió', orden: 'usuario', ocultarEnMovil: true, celda: (v) => v.usuario },
    { titulo: 'Productos', orden: 'productos', ocultarEnMovil: true, className: 'text-center', celda: (v) => <span className="badge badge-grey">{v.productos}</span> },
    {
      titulo: 'Pago',
      ocultarEnMovil: true,
      className: 'text-center',
      celda: (v) => (
        <>
          <span className={`label label-sm ${v.metodoPago === 'efectivo' ? 'label-success' : v.metodoPago === 'qr' ? 'label-info' : 'label-purple'}`}>
            {{ efectivo: 'Efectivo', qr: 'QR', mixto: 'Mixto' }[v.metodoPago]}
          </span>
          {v.metodoPago === 'mixto' && (
            <div className="smaller-80 grey">
              Ef. {v.efectivo} · QR {v.qr}
            </div>
          )}
        </>
      ),
    },
    {
      titulo: 'Total (Bs)',
      orden: 'total',
      className: 'text-right',
      celda: (v) =>
        v.anulada ? (
          <span className="total-anulado">
            <span className="label label-danger label-sm" title="Venta anulada">
              <span className="hidden-xs">Anulada</span>
              <i className="ace-icon fa fa-ban visible-xs-inline" aria-hidden="true" />
            </span>{' '}
            <del>{v.total}</del>
          </span>
        ) : (
          <strong>{v.total}</strong>
        ),
    },
    {
      titulo: 'Ver',
      className: 'col-acciones',
      celda: (v) => <BotonIcono icono="eye" titulo="Ver venta" etiqueta={`Ver venta ${v.id}`} onClick={() => setDetalle(v.id)} />,
    },
  ];

  const periodo = textoPeriodo(f.periodo).toLowerCase();

  return (
    <>
      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="money" valor={consulta.data ? `Bs ${consulta.data.totalVendido}` : undefined} titulo={`Vendido (${periodo})`} ayuda="Total vendido en el período." />
        <Infobox color="blue" icono="shopping-cart" valor={consulta.data?.ventasValidas} titulo={`Ventas (${periodo})`} ayuda="Cantidad de ventas del período." />
        <Infobox color="blue2" icono="money" valor={consulta.data ? `Bs ${consulta.data.cobradoEfectivo}` : undefined} titulo="Cobrado en efectivo" ayuda="Incluye la parte en efectivo de las ventas mixtas." />
        <Infobox color="purple" icono="qrcode" valor={consulta.data ? `Bs ${consulta.data.cobradoQr}` : undefined} titulo="Cobrado por QR" ayuda="Incluye la parte por QR de las ventas mixtas." />
      </div>

      <Widget titulo="Historial de ventas" icono="history">
        <BarraFiltros
          onConsultar={filtros.aplicar}
          hayCambios={filtros.hayCambios}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion="Historial de ventas"
          archivo="ventas"
          exportar={(formato) => exportar('/ventas/exportar', formato, { ...parametros, q: listado.parametros.q, orden: listado.parametros.orden, dir: listado.parametros.dir })}
        >
          <CampoFiltro etiqueta="Estado" id="f-estado" ancho="sm">
            <select id="f-estado" className="form-control input-sm" value={b.estado} onChange={(e) => filtros.cambiar('estado', e.target.value as EstadoVenta)}>
              <option value="todas">Todas</option>
              <option value="validas">Válidas</option>
              <option value="anuladas">Anuladas</option>
            </select>
          </CampoFiltro>
          <CampoFiltro etiqueta="Pago" id="f-pago" ancho="sm">
            <MultiSelect
              id="f-pago"
              valor={b.metodos}
              onCambiar={(v) => filtros.cambiar('metodos', v)}
              opciones={[{ valor: 'efectivo', texto: 'Efectivo' }, { valor: 'qr', texto: 'QR' }, { valor: 'mixto', texto: 'Mixto' }]}
            />
          </CampoFiltro>
          <CampoFiltro etiqueta="Vendedor" id="f-vendedor" ancho="md">
            <MultiSelect
              id="f-vendedor"
              valor={b.usuarioIds}
              onCambiar={(v) => filtros.cambiar('usuarioIds', v)}
              opciones={vendedores.data?.map((v) => ({ valor: v.id, texto: v.nombre }))}
              cargando={vendedores.isLoading}
            />
          </CampoFiltro>
          <CampoFiltro etiqueta="Cliente" ancho="lg">
            <SelectBuscador
              valor={b.cliente?.id ?? null}
              onCambiar={(id, opcion) => filtros.cambiar('cliente', id && opcion ? { id, nombre: opcion.texto } : null)}
              opciones={clientes.data?.map((c) => ({ id: c.id, texto: c.nombre, detalle: c.telefono }))}
              onBuscar={setTextoCliente}
              textoSeleccionado={b.cliente?.nombre}
              cargando={clientes.isFetching}
              placeholder="Todos"
              limpiable
            />
          </CampoFiltro>
          <CampoFiltro etiqueta="Período" ancho="md">
            <CampoPeriodo valor={b.periodo} onCambiar={(p) => filtros.cambiar('periodo', p)} />
          </CampoFiltro>
        </BarraFiltros>
        <TablaPaginada
          columnas={columnas}
          resultado={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.isError ? consulta.error : null}
          claveFila={(v) => v.id}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          ocultarBuscador
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
          orden={listado.orden}
          onOrdenar={listado.ordenar}
        />
      </Widget>

      {detalle !== null && <DetalleVentaModal ventaId={detalle} onCerrar={() => setDetalle(null)} />}
    </>
  );
}
