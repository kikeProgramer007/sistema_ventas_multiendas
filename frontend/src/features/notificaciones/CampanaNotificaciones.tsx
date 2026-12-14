import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useResumenProductos } from '@/features/productos/hooks';
import { tokenStorage } from '@/shared/api/tokenStorage';
import { notificar } from '@/shared/utils/notificar';
import { notificacionesApi, type Notificacion } from './api';
import { useMarcarLeida, useMarcarTodas, useNotificaciones } from './hooks';
import { cuandoFue, estiloDe } from './presentacion';

const VISIBLES = 6;

// Al iniciar sesión, si hay notificaciones sin leer, el menú se abre solo una vez por sesión.
const claveSesion = () => `farmacia.notificacionesMostradas.${(tokenStorage.leer() ?? '').slice(-12)}`;
const yaSeMostro = () => {
  try {
    return sessionStorage.getItem(claveSesion()) === '1';
  } catch {
    return true;
  }
};
const marcarMostrada = () => {
  try {
    sessionStorage.setItem(claveSesion(), '1');
  } catch {
    /* sin almacenamiento */
  }
};

// Campana de la barra superior (menú "dropdown-navbar" de Ace): alertas de inventario + últimas notificaciones.
export function CampanaNotificaciones() {
  const { puede } = useAuth();
  const navigate = useNavigate();
  const { data } = useNotificaciones('todas', 1, VISIBLES);
  const { data: inventario } = useResumenProductos(puede('productos'));
  const marcarLeida = useMarcarLeida();
  const marcarTodas = useMarcarTodas();
  const ref = useRef<HTMLLIElement>(null);

  // 'auto' = todavía no lo tocó: al entrar al sistema se abre solo si había notificaciones sin leer.
  // Para decidirlo se usa lo que había AL ENTRAR (no se actualiza en vivo): lo que llega después
  // se avisa con la notificación emergente y su sonido, sin abrir el menú.
  const [estado, setEstado] = useState<'auto' | 'abierto' | 'cerrado'>('auto');
  const [abrirAlEntrar] = useState(() => !yaSeMostro());
  const { data: alEntrar } = useQuery({
    queryKey: ['al-entrar', 'notificaciones', claveSesion()],
    queryFn: () => notificacionesApi.listar('no_leidas', 1, 1),
    enabled: abrirAlEntrar,
    staleTime: Infinity,
  });
  const noLeidas = data?.noLeidas ?? 0;
  const autoAbierto = estado === 'auto' && abrirAlEntrar && (alEntrar?.noLeidas ?? 0) > 0;
  const visible = estado === 'abierto' || autoAbierto;
  const setAbierto = (v: boolean) => setEstado(v ? 'abierto' : 'cerrado');

  // Se abrió solo: en esta sesión ya no se vuelve a abrir solo (aunque se recargue la página).
  useEffect(() => {
    if (autoAbierto) marcarMostrada();
  }, [autoAbierto]);

  const cerrar = () => setAbierto(false);

  // Al cambiar de pantalla, el menú se cierra.
  const { pathname } = useLocation();
  const rutaAnterior = useRef(pathname);
  useEffect(() => {
    if (rutaAnterior.current === pathname) return;
    rutaAnterior.current = pathname;
    setEstado('cerrado');
  }, [pathname]);

  useEffect(() => {
    if (!visible) return;
    const salir = () => setEstado('cerrado');
    const alClic = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) salir();
    };
    const alTecla = (e: KeyboardEvent) => e.key === 'Escape' && salir();
    document.addEventListener('mousedown', alClic);
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('mousedown', alClic);
      document.removeEventListener('keydown', alTecla);
    };
  }, [visible]);

  const abrirNotificacion = (n: Notificacion) => {
    if (!n.leida) marcarLeida.mutate(n.id);
    cerrar();
    if (n.enlace) void navigate(n.enlace, { replace: true });
  };

  const leerTodas = async () => {
    try {
      await marcarTodas.mutateAsync();
    } catch (e) {
      notificar.error(e);
    }
  };

  // Alertas de inventario en vivo (como los contadores "+12" de la plantilla).
  const alertas = inventario
    ? [
        { n: inventario.agotados, texto: 'Productos agotados', icono: 'times-circle', color: 'danger', alerta: 'agotados', badge: 'danger' },
        { n: inventario.stockBajo, texto: 'Con stock bajo', icono: 'exclamation-triangle', color: 'warning', alerta: 'stock_bajo', badge: 'warning' },
      ].filter((a) => a.n > 0)
    : [];

  const total = noLeidas + alertas.length;

  return (
    <li ref={ref} className={`purple dropdown-modal campana-notificaciones${visible ? ' open' : ''}`}>
      <a
        href="#"
        className="dropdown-toggle"
        title="Notificaciones"
        aria-label={`Notificaciones${noLeidas ? `: ${noLeidas} sin leer` : ''}`}
        aria-haspopup="true"
        aria-expanded={visible}
        onClick={(e) => {
          e.preventDefault();
          if (visible) cerrar();
          else setAbierto(true);
        }}
      >
        <i className={`ace-icon fa fa-bell${noLeidas ? ' icon-animated-bell' : ''}`} aria-hidden="true" />
        {total > 0 && <span className="badge badge-important">{noLeidas || alertas.length}</span>}
      </a>

      <ul className="dropdown-menu-right dropdown-navbar navbar-pink dropdown-menu dropdown-caret dropdown-close">
        <li className="dropdown-header">
          <i className="ace-icon fa fa-bell" aria-hidden="true" />{' '}
          {noLeidas ? `${noLeidas} ${noLeidas === 1 ? 'notificación sin leer' : 'notificaciones sin leer'}` : 'Notificaciones'}
          {noLeidas > 0 && (
            <button type="button" className="btn-enlace leer-todas" disabled={marcarTodas.isPending} onClick={() => void leerTodas()}>
              Marcar todas como leídas
            </button>
          )}
        </li>

        <li className="dropdown-content">
          <ul className="dropdown-menu dropdown-navbar navbar-pink">
            {alertas.map((a) => (
              <li key={a.alerta}>
                <Link to={`/productos?alerta=${a.alerta}`} replace onClick={cerrar}>
                  <div className="clearfix">
                    <span className="pull-left">
                      <i className={`btn btn-xs no-hover btn-${a.color} fa fa-${a.icono}`} aria-hidden="true" /> {a.texto}
                    </span>
                    <span className={`pull-right badge badge-${a.badge}`}>{a.n}</span>
                  </div>
                </Link>
              </li>
            ))}

            {data?.datos.map((n) => {
              const estilo = estiloDe(n.categoria);
              return (
                <li key={n.id} className={n.leida ? 'leida' : 'sin-leer'}>
                  <a
                    href={n.enlace ?? '#'}
                    onClick={(e) => {
                      e.preventDefault();
                      abrirNotificacion(n);
                    }}
                  >
                    <div className="clearfix item-notificacion">
                      <i className={`btn btn-xs no-hover btn-${estilo.color} fa fa-${estilo.icono}`} aria-hidden="true" />
                      <span className="item-notificacion-texto">
                        <span className="item-notificacion-titulo">{n.titulo}</span>
                        <small>
                          {cuandoFue(n.fechaAviso)}
                          {n.creadoPor && !n.sistema && ` · ${n.creadoPor.nombre}`}
                        </small>
                      </span>
                      {!n.leida && <span className="punto-sin-leer" aria-label="Sin leer" />}
                    </div>
                  </a>
                </li>
              );
            })}

            {!alertas.length && data && !data.datos.length && <li className="sin-notificaciones">No tienes notificaciones.</li>}
          </ul>
        </li>

        <li className="dropdown-footer">
          <Link to="/notificaciones" replace onClick={cerrar}>
            Ver todas las notificaciones <i className="ace-icon fa fa-arrow-right" aria-hidden="true" />
          </Link>
        </li>
      </ul>
    </li>
  );
}
