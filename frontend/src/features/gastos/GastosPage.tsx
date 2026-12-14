import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { useTurnoActual } from '@/features/caja/turnos';
import { FiltroCaja, nombreCaja, SinTurno, TurnoMovimiento } from '@/features/caja/MovimientosCaja';
import { useListado } from '@/shared/hooks/useListado';
import { useFiltros } from '@/shared/hooks/useFiltros';
import { exportar } from '@/shared/utils/exportar';
import { PERIODOS, textoPeriodo, type Periodo } from '@/shared/utils/periodos';
import { BarraFiltros, CampoFiltro } from '@/shared/components/BarraFiltros';
import { BotonIcono } from '@/shared/components/BotonesFila';
import { CampoPeriodo } from '@/shared/components/CampoPeriodo';
import { Infobox } from '@/shared/components/Infobox';
import { MultiSelect } from '@/shared/components/MultiSelect';
import { TablaPaginada, type Columna } from '@/shared/components/TablaPaginada';
import { Tooltip } from '@/shared/components/Tooltip';
import { Widget } from '@/shared/components/Widget';
import { formatearFechaHora, formatearFechaHoraCorta } from '@/features/ventas/fechas';
import { gastosApi, NOMBRE_METODO, useCategoriasGasto, useGastos, type Gasto, type MetodoGasto } from './api';
import { NuevoGastoModal } from './NuevoGastoModal';
import { DetalleGastoModal } from './DetalleGastoModal';

interface Filtros {
  estado: 'todos' | 'validos' | 'anulados';
  categoriaIds: number[];
  metodos: MetodoGasto[];
  usuarioIds: number[];
  periodo: Periodo;
  turnoId: number | null;
}

const COLOR_METODO: Record<MetodoGasto, string> = { efectivo: 'label-success', qr: 'label-info', mixto: 'label-warning' };

// Gastos de la farmacia: los de efectivo salen de la caja abierta.
export function GastosPage() {
  const { usuario, puede } = useAuth();
  const admin = !!usuario?.esAdmin;
  const turno = useTurnoActual(puede('nueva_venta'));
  const caja = turno.data;
  const listado = useListado(10, { campo: 'id', dir: 'desc' });
  const filtros = useFiltros<Filtros>({ estado: 'todos', categoriaIds: [], metodos: [], usuarioIds: [], periodo: PERIODOS.hoy(), turnoId: null }, listado.reiniciarPagina);
  const [nuevo, setNuevo] = useState(false);
  const [detalle, setDetalle] = useState<number | null>(null);
  const categorias = useCategoriasGasto();
  const usuarios = useQuery({ queryKey: ['gastos', 'usuarios'], queryFn: gastosApi.usuarios, enabled: admin, staleTime: 5 * 60_000 });

  const f = filtros.aplicados;
  const b = filtros.borrador;
  const parametros = {
    estado: f.estado,
    categoriaIds: f.categoriaIds.join(',') || undefined,
    metodos: f.metodos.join(',') || undefined,
    usuarioIds: admin ? f.usuarioIds.join(',') || undefined : undefined,
    turnoId: admin ? f.turnoId ?? undefined : caja?.id,
    desde: admin ? f.periodo.desde || undefined : undefined,
    hasta: admin ? f.periodo.hasta || undefined : undefined,
  };
  const consulta = useGastos({ ...listado.parametros, ...parametros }, admin || !!caja);
  if (!admin && (!caja || turno.isError)) return <SinTurno turno={turno} />;
  const d = consulta.data;
  const periodo = admin ? textoPeriodo(f.periodo).toLowerCase() : 'mi turno';

  const columnas: Columna<Gasto>[] = [
    { titulo: 'N°', orden: 'id', celda: (g) => <span className="codigo-barras">{String(g.id).padStart(5, '0')}</span> },
    {
      titulo: 'Fecha',
      orden: 'fecha',
      celda: (g) => (
        <>
          <span className="hidden-xs">{formatearFechaHora(g.fecha)}</span>
          <span className="visible-xs-inline">{formatearFechaHoraCorta(g.fecha)}</span>
        </>
      ),
    },
    {
      titulo: 'Gasto',
      orden: 'descripcion',
      celda: (g) => (
        <>
          <strong className="producto-nombre">{g.descripcion}</strong>
          <small className="producto-sub">{g.categoria.nombre}</small>
        </>
      ),
    },
    { titulo: 'Pago', orden: 'metodo', ocultarEnMovil: true, className: 'text-center', celda: (g) => <span className={`label label-sm ${COLOR_METODO[g.metodo]}`}>{NOMBRE_METODO[g.metodo]}</span> },
    ...(admin ? [{
      titulo: 'Registró', orden: 'usuario', ocultarEnMovil: true,
      celda: (g: Gasto) => <>{g.usuario.nombre}<small className="producto-sub">{nombreCaja(g.turnoId)}</small></>,
    }] : []),
    {
      titulo: 'Monto (Bs)',
      orden: 'monto',
      className: 'text-right',
      celda: (g) =>
        g.anulado ? (
          <span className="total-anulado"><span className="label label-danger label-sm">Anulado</span> <del>{g.monto}</del></span>
        ) : (
          <strong className="red">−{g.monto}</strong>
        ),
    },
    { titulo: 'Ver', className: 'col-acciones', celda: (g) => <BotonIcono icono="eye" titulo="Ver gasto" etiqueta={`Ver gasto ${g.id}`} onClick={() => setDetalle(g.id)} /> },
  ];

  return (
    <>
      {!admin && caja && <TurnoMovimiento caja={caja} />}
      <div className="infobox-container fila-indicadores">
        <Infobox color="red" icono="credit-card" valor={d && `Bs ${d.totalGastado}`} titulo={`Gastado (${periodo})`} ayuda="Total gastado en el período." />
        <Infobox color="green" icono="money" valor={d && `Bs ${d.porMetodo.efectivo}`} titulo="De la caja (efectivo)" ayuda="Pagado con efectivo de la caja." />
        <Infobox color="blue" icono="qrcode" valor={d && `Bs ${d.porMetodo.qr}`} titulo="Por QR" ayuda="Pagado por QR (no sale del cajón)." />
        <Infobox color="grey" icono="list" valor={d?.gastosValidos} titulo="Movimientos válidos" ayuda="Los anulados se excluyen de todos los totales." />
      </div>

      <Widget
        titulo={admin ? `Gastos · ${f.turnoId === null ? 'Todos los movimientos' : nombreCaja(f.turnoId)}` : 'Gastos de mi caja'}
        icono="credit-card"
        acciones={
          <Tooltip texto="Registrar un gasto">
            <button type="button" className="btn btn-sm btn-primary btn-accion" disabled={turno.isPending || turno.isError} onClick={() => setNuevo(true)}>
              <i className="ace-icon fa fa-plus" aria-hidden="true" /> Registrar gasto
            </button>
          </Tooltip>
        }
      >
        <BarraFiltros
          onConsultar={filtros.aplicar}
          hayCambios={filtros.hayCambios}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion="Gastos"
          archivo="gastos"
          exportar={(formato) => exportar('/gastos/exportar', formato, { ...parametros, q: listado.parametros.q, orden: listado.parametros.orden, dir: listado.parametros.dir })}
        >
          <CampoFiltro etiqueta="Estado" id="f-estado" ancho="sm">
            <select id="f-estado" className="form-control input-sm" value={b.estado} onChange={(e) => filtros.cambiar('estado', e.target.value as Filtros['estado'])}>
              <option value="todos">Todos</option>
              <option value="validos">Válidos</option>
              <option value="anulados">Anulados</option>
            </select>
          </CampoFiltro>
          <CampoFiltro etiqueta="Categoría" id="f-categoria" ancho="lg">
            <MultiSelect id="f-categoria" valor={b.categoriaIds} onCambiar={(v) => filtros.cambiar('categoriaIds', v)} opciones={categorias.data?.map((c) => ({ valor: c.id, texto: c.nombre }))} placeholder="Todas" cargando={categorias.isLoading} />
          </CampoFiltro>
          <CampoFiltro etiqueta="Pago" id="f-pago" ancho="sm">
            <MultiSelect id="f-pago" valor={b.metodos} onCambiar={(v) => filtros.cambiar('metodos', v)} opciones={(Object.keys(NOMBRE_METODO) as MetodoGasto[]).map((m) => ({ valor: m, texto: NOMBRE_METODO[m] }))} />
          </CampoFiltro>
          {admin && (
            <>
              <CampoFiltro etiqueta="Registró" id="f-usuario" ancho="md">
                <MultiSelect id="f-usuario" valor={b.usuarioIds} onCambiar={(v) => filtros.cambiar('usuarioIds', v)} opciones={usuarios.data?.map((u) => ({ valor: u.id, texto: u.nombre }))} cargando={usuarios.isLoading} />
              </CampoFiltro>
              <CampoFiltro etiqueta="Período" ancho="md">
                <CampoPeriodo valor={b.periodo} onCambiar={(p) => { filtros.cambiar('periodo', p); filtros.cambiar('turnoId', null); }} />
              </CampoFiltro>
              <FiltroCaja periodo={b.periodo} valor={b.turnoId} cambiar={(id) => filtros.cambiar('turnoId', id)} />
            </>
          )}
        </BarraFiltros>
        <TablaPaginada
          columnas={columnas}
          resultado={d}
          cargando={consulta.isFetching}
          error={consulta.isError ? consulta.error : null}
          claveFila={(g) => g.id}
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

      {nuevo && <NuevoGastoModal key={caja?.id ?? 0} onCerrar={() => setNuevo(false)} />}
      {detalle !== null && <DetalleGastoModal gastoId={detalle} onCerrar={() => setDetalle(null)} />}
    </>
  );
}
