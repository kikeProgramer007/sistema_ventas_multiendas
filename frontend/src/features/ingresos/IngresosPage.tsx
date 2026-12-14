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
import { ingresosApi, NOMBRE_METODO, useCategoriasIngreso, useIngresos, type Ingreso, type MetodoIngreso } from './api';
import { NuevoIngresoModal } from './NuevoIngresoModal';
import { DetalleIngresoModal } from './DetalleIngresoModal';

interface Filtros {
  estado: 'todos' | 'validos' | 'anulados';
  categoriaIds: number[];
  metodos: MetodoIngreso[];
  usuarioIds: number[];
  periodo: Periodo;
  turnoId: number | null;
}

const COLOR_METODO: Record<MetodoIngreso, string> = { efectivo: 'label-success', qr: 'label-info', mixto: 'label-warning' };

// Otros ingresos (no son ventas): los de efectivo entran a la caja abierta.
export function IngresosPage() {
  const { usuario, puede } = useAuth();
  const admin = !!usuario?.esAdmin;
  const turno = useTurnoActual(puede('nueva_venta'));
  const caja = turno.data;
  const listado = useListado(10, { campo: 'id', dir: 'desc' });
  const filtros = useFiltros<Filtros>({ estado: 'todos', categoriaIds: [], metodos: [], usuarioIds: [], periodo: PERIODOS.hoy(), turnoId: null }, listado.reiniciarPagina);
  const [nuevo, setNuevo] = useState(false);
  const [detalle, setDetalle] = useState<number | null>(null);
  const categorias = useCategoriasIngreso();
  const usuarios = useQuery({ queryKey: ['ingresos', 'usuarios'], queryFn: ingresosApi.usuarios, enabled: admin, staleTime: 5 * 60_000 });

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
  const consulta = useIngresos({ ...listado.parametros, ...parametros }, admin || !!caja);
  if (!admin && (!caja || turno.isError)) return <SinTurno turno={turno} />;
  const d = consulta.data;
  const periodo = admin ? textoPeriodo(f.periodo).toLowerCase() : 'mi turno';

  const columnas: Columna<Ingreso>[] = [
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
      titulo: 'Ingreso',
      orden: 'descripcion',
      celda: (g) => (
        <>
          <strong className="producto-nombre">{g.descripcion}</strong>
          <small className="producto-sub">{g.categoria.nombre}</small>
        </>
      ),
    },
    { titulo: 'Recibido', orden: 'metodo', ocultarEnMovil: true, className: 'text-center', celda: (g) => <span className={`label label-sm ${COLOR_METODO[g.metodo]}`}>{NOMBRE_METODO[g.metodo]}</span> },
    ...(admin ? [{
      titulo: 'Registró', orden: 'usuario', ocultarEnMovil: true,
      celda: (g: Ingreso) => <>{g.usuario.nombre}<small className="producto-sub">{nombreCaja(g.turnoId)}</small></>,
    }] : []),
    {
      titulo: 'Monto (Bs)',
      orden: 'monto',
      className: 'text-right',
      celda: (g) =>
        g.anulado ? (
          <span className="total-anulado"><span className="label label-danger label-sm">Anulado</span> <del>{g.monto}</del></span>
        ) : (
          <strong className="green">+{g.monto}</strong>
        ),
    },
    { titulo: 'Ver', className: 'col-acciones', celda: (g) => <BotonIcono icono="eye" titulo="Ver ingreso" etiqueta={`Ver ingreso ${g.id}`} onClick={() => setDetalle(g.id)} /> },
  ];

  return (
    <>
      {!admin && caja && <TurnoMovimiento caja={caja} />}
      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="plus-circle" valor={d && `Bs ${d.totalIngresado}`} titulo={`Ingresado (${periodo})`} ayuda="Total ingresado en el período." />
        <Infobox color="orange" icono="money" valor={d && `Bs ${d.porMetodo.efectivo}`} titulo="A la caja (efectivo)" ayuda="Ingresos en efectivo al cajón." />
        <Infobox color="blue" icono="qrcode" valor={d && `Bs ${d.porMetodo.qr}`} titulo="Por QR" ayuda="Ingresos cobrados por QR." />
        <Infobox color="grey" icono="list" valor={d?.ingresosValidos} titulo="Movimientos válidos" ayuda="Los anulados se excluyen de todos los totales." />
      </div>

      <Widget
        titulo={admin ? `Otros ingresos · ${f.turnoId === null ? 'Todos los movimientos' : nombreCaja(f.turnoId)}` : 'Otros ingresos de mi caja'}
        icono="plus-circle"
        acciones={
          <Tooltip texto="Registrar un ingreso">
            <button type="button" className="btn btn-sm btn-primary btn-accion" disabled={turno.isPending || turno.isError} onClick={() => setNuevo(true)}>
              <i className="ace-icon fa fa-plus" aria-hidden="true" /> Registrar ingreso
            </button>
          </Tooltip>
        }
      >
        <BarraFiltros
          onConsultar={filtros.aplicar}
          hayCambios={filtros.hayCambios}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion="Otros ingresos"
          archivo="otros-ingresos"
          exportar={(formato) => exportar('/ingresos/exportar', formato, { ...parametros, q: listado.parametros.q, orden: listado.parametros.orden, dir: listado.parametros.dir })}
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
          <CampoFiltro etiqueta="Recibido" id="f-pago" ancho="sm">
            <MultiSelect id="f-pago" valor={b.metodos} onCambiar={(v) => filtros.cambiar('metodos', v)} opciones={(Object.keys(NOMBRE_METODO) as MetodoIngreso[]).map((m) => ({ valor: m, texto: NOMBRE_METODO[m] }))} />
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

      {nuevo && <NuevoIngresoModal key={caja?.id ?? 0} onCerrar={() => setNuevo(false)} />}
      {detalle !== null && <DetalleIngresoModal ingresoId={detalle} onCerrar={() => setDetalle(null)} />}
    </>
  );
}
