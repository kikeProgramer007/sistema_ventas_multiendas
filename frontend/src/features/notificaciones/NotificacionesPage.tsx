import { useState } from 'react';
import { useNavigate } from 'react-router';
import { notificar } from '@/shared/utils/notificar';
import { Tooltip } from '@/shared/components/Tooltip';
import { Widget } from '@/shared/components/Widget';
import { Paginacion } from '@/shared/components/Paginacion';
import { BotonesFila, BotonIcono } from '@/shared/components/BotonesFila';
import { AlertaError } from '@/shared/components/AlertaError';
import { LineasEsqueleto } from '@/shared/components/Cargando';
import type { EstadoLista, Notificacion } from './api';
import { useEliminarNotificacion, useMarcarLeida, useMarcarTodas, useNotificaciones, useProgramadas } from './hooks';
import { cuandoFue, estiloDe, fechaCompleta } from './presentacion';
import { RecordatorioModal } from './RecordatorioModal';

const POR_PAGINA = 15;

// Todas las notificaciones del usuario: avisos del sistema, avisos de administración y recordatorios.
export function NotificacionesPage() {
  const [estado, setEstado] = useState<EstadoLista>('todas');
  const [pagina, setPagina] = useState(1);
  const [nuevo, setNuevo] = useState(false);
  const consulta = useNotificaciones(estado, pagina, POR_PAGINA);
  const programadas = useProgramadas();
  const marcarTodas = useMarcarTodas();
  const data = consulta.data;

  const cambiarEstado = (e: EstadoLista) => {
    setEstado(e);
    setPagina(1);
  };

  const leerTodas = async () => {
    try {
      const { marcadas } = await marcarTodas.mutateAsync();
      notificar.exito(marcadas ? `${marcadas} marcada(s) como leída(s)` : 'No había notificaciones sin leer');
    } catch (e) {
      notificar.error(e);
    }
  };

  return (
    <>
      <div className="row">
        <div className="col-md-8">
          <Widget
            titulo={data ? `Notificaciones · ${data.noLeidas} sin leer` : 'Notificaciones'}
            icono="bell"
            sinRelleno
            cargando={consulta.isFetching && !consulta.isLoading}
            acciones={
              <Tooltip texto="Programar un recordatorio">
                <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setNuevo(true)}>
                  <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nuevo recordatorio
                </button>
              </Tooltip>
            }
          >
            <div className="tabla-toolbar">
              <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Filtrar notificaciones">
                {(['todas', 'no_leidas'] as const).map((e) => (
                  <button key={e} type="button" className={`btn ${estado === e ? 'btn-primary' : 'btn-white'}`} aria-pressed={estado === e} onClick={() => cambiarEstado(e)}>
                    {e === 'todas' ? 'Todas' : 'Sin leer'}
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-sm btn-white btn-default" disabled={!data?.noLeidas || marcarTodas.isPending} onClick={() => void leerTodas()}>
                <i className="ace-icon fa fa-check-square-o" aria-hidden="true" /> Marcar todas como leídas
              </button>
            </div>

            {consulta.isError ? (
              <div className="padding-8">
                <AlertaError error={consulta.error} onReintentar={() => void consulta.refetch()} compacta />
              </div>
            ) : consulta.isLoading ? (
              <div className="padding-8">
                <LineasEsqueleto lineas={5} />
              </div>
            ) : !data?.datos.length ? (
              <p className="padding-8 text-muted">{estado === 'no_leidas' ? 'No tienes notificaciones sin leer.' : 'Todavía no tienes notificaciones.'}</p>
            ) : (
              <ul className="lista-notificaciones">
                {data.datos.map((n) => (
                  <FilaNotificacion key={n.id} n={n} />
                ))}
              </ul>
            )}

            {data && data.paginas > 1 && (
              <div className="tabla-pie">
                <span className="text-muted">
                  {data.total} notificación(es)
                </span>
                <Paginacion pagina={pagina} paginas={data.paginas} onCambiar={setPagina} />
              </div>
            )}
          </Widget>
        </div>

        <div className="col-md-4">
          <Widget titulo="Programados" icono="clock-o" sinRelleno>
            {programadas.isLoading ? (
              <div className="padding-8">
                <LineasEsqueleto lineas={3} />
              </div>
            ) : !programadas.data?.length ? (
              <p className="padding-8 text-muted">No hay recordatorios programados. Usa “Nuevo recordatorio” y elige una fecha y hora.</p>
            ) : (
              <ul className="lista-notificaciones">
                {programadas.data.map((n) => (
                  <FilaNotificacion key={n.id} n={n} programada />
                ))}
              </ul>
            )}
          </Widget>
        </div>
      </div>
      {nuevo && <RecordatorioModal onCerrar={() => setNuevo(false)} />}
    </>
  );
}

function FilaNotificacion({ n, programada }: { n: Notificacion; programada?: boolean }) {
  const navigate = useNavigate();
  const marcarLeida = useMarcarLeida();
  const eliminar = useEliminarNotificacion();
  const estilo = estiloDe(n.categoria);

  const borrar = async () => {
    if (!(await notificar.confirmar('¿Eliminar esta notificación?', `"${n.titulo}"`, 'Sí, eliminar'))) return;
    try {
      await eliminar.mutateAsync(n.id);
      notificar.exito('Notificación eliminada');
    } catch (e) {
      notificar.error(e);
    }
  };

  return (
    <li className={`fila-notificacion${!n.leida && !programada ? ' sin-leer' : ''}`}>
      <i className={`btn btn-xs no-hover btn-${estilo.color} fa fa-${estilo.icono}`} aria-hidden="true" />
      <div className="fila-notificacion-cuerpo">
        <strong>{n.titulo}</strong>
        {n.mensaje && <p>{n.mensaje}</p>}
        <small className="text-muted" title={fechaCompleta(n.fechaAviso)}>
          {programada ? `Se avisará el ${fechaCompleta(n.fechaAviso)}` : cuandoFue(n.fechaAviso)} · {estilo.nombre}
          {n.paraTodos && !n.sistema && ' · Para todos'}
          {n.creadoPor && !n.sistema && ` · ${n.creadoPor.nombre}`}
        </small>
      </div>
      <BotonesFila nombre={n.titulo} onEliminar={n.puedeEliminar ? () => void borrar() : undefined} deshabilitado={eliminar.isPending}>
        {n.enlace && (
          <BotonIcono
            icono="external-link"
            titulo="Abrir"
            etiqueta={`Ir a ${n.titulo}`}
            onClick={() => {
              if (!n.leida) marcarLeida.mutate(n.id);
              void navigate(n.enlace!, { replace: true });
            }}
          />
        )}
        {!n.leida && !programada && (
          <BotonIcono icono="check" titulo="Marcar leída" etiqueta={`Marcar como leída ${n.titulo}`} onClick={() => marcarLeida.mutate(n.id)} deshabilitado={marcarLeida.isPending} />
        )}
      </BotonesFila>
    </li>
  );
}
