import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/features/auth/AuthContext';
import { CambiarClaveModal } from '@/features/auth/CambiarClaveModal';
import { CompartirAccesoModal } from '@/features/acceso/CompartirAccesoModal';
import { useEstadoTiempoReal } from '@/shared/tiempo-real/TiempoRealContext';
import { useConfiguracion } from '@/features/configuracion/hooks';
import { MarcaTienda } from '@/features/configuracion/MarcaTienda';
import { CampanaNotificaciones } from '@/features/notificaciones/CampanaNotificaciones';

const TEXTO_CONEXION = {
  conectado: 'Conectado: los cambios de otras cajas se ven al instante',
  conectando: 'Conectando con el servidor…',
  desconectado: 'Sin conexión en tiempo real. Reintentando…',
} as const;

interface Props {
  fija: boolean;
  contenedor: boolean;
  /** Terminó la prueba: sin notificaciones (sus datos no se pueden leer hasta activar). */
  bloqueado?: boolean;
  onAlternarMenuMovil: () => void;
}

export function Navbar({ fija, contenedor, bloqueado = false, onAlternarMenuMovil }: Props) {
  const { usuario, cerrarSesion, puede } = useAuth();
  const conexion = useEstadoTiempoReal();
  const { data: farmacia } = useConfiguracion();
  const [abierto, setAbierto] = useState(false);
  const [cambiandoClave, setCambiandoClave] = useState(false);
  const [compartiendo, setCompartiendo] = useState(false);
  const menuRef = useRef<HTMLLIElement>(null);

  // Cierra el menú de usuario al hacer clic fuera o presionar Escape.
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setAbierto(false);
    };
    const alTecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', alClic);
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('mousedown', alClic);
      document.removeEventListener('keydown', alTecla);
    };
  }, [abierto]);

  return (
    <header id="navbar" className={`navbar navbar-default${fija ? ' navbar-fixed-top' : ''}`}>
      <div className={`navbar-container${contenedor ? ' container' : ''}`} id="navbar-container">
        <button
          type="button"
          className="navbar-toggle menu-toggler pull-left"
          aria-controls="sidebar"
          aria-label="Abrir menú de navegación"
          onClick={onAlternarMenuMovil}
        >
          <span className="icon-bar" />
          <span className="icon-bar" />
          <span className="icon-bar" />
        </button>
        <div className="navbar-header pull-left">
          <Link to="/" replace className="navbar-brand">
            <MarcaTienda logo={farmacia?.logo} className="logo-navbar" />{' '}
            <span>{farmacia?.nombre ?? 'BITSYS Comercial'}</span>
          </Link>
        </div>
        <div className="navbar-buttons navbar-header pull-right" role="navigation" aria-label="Cuenta de usuario">
          <ul className="nav ace-nav">
            {!bloqueado && <CampanaNotificaciones />}
            <li className="indicador-conexion" title={TEXTO_CONEXION[conexion]}>
              <span className={`punto-conexion ${conexion}`} aria-hidden="true" />
              <span className="texto-conexion">{conexion === 'conectado' ? 'En línea' : conexion === 'conectando' ? 'Conectando…' : 'Sin conexión'}</span>
            </li>
            <li ref={menuRef} className={`dropdown-modal user-account${abierto ? ' open' : ''}`}>
              <a
                href="#"
                className="dropdown-toggle"
                aria-haspopup="true"
                aria-expanded={abierto}
                onClick={(e) => {
                  e.preventDefault();
                  setAbierto((v) => !v);
                }}
              >
                <span className="user-avatar">
                  <i className="fa fa-user" aria-hidden="true" />
                </span>
                <span className="user-info">
                  <small>Bienvenido/a</small>
                  {usuario?.nombre}
                </span>
                <i className="ace-icon fa fa-angle-down" aria-hidden="true" />
              </a>
              <ul className="user-menu dropdown-menu-right dropdown-menu dropdown-caret dropdown-close">
                <li className="dropdown-header">
                  {usuario?.nombre}
                  <small className="block">@{usuario?.usuario}{usuario?.esAdmin ? ' · Administrador' : ''}</small>
                </li>
                <li>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      setAbierto(false);
                      setCambiandoClave(true);
                    }}
                  >
                    <i className="ace-icon fa fa-key" aria-hidden="true" /> Cambiar contraseña
                  </a>
                </li>
                {puede('configuracion') && !bloqueado && (
                  <li>
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        setAbierto(false);
                        setCompartiendo(true);
                      }}
                    >
                      <i className="ace-icon fa fa-share-alt" aria-hidden="true" /> Compartir acceso
                    </a>
                  </li>
                )}
                <li className="divider" />
                <li>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      cerrarSesion();
                    }}
                  >
                    <i className="ace-icon fa fa-sign-out" aria-hidden="true" /> Cerrar sesión
                  </a>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </div>
      {cambiandoClave && <CambiarClaveModal onCerrar={() => setCambiandoClave(false)} />}
      {compartiendo && <CompartirAccesoModal onCerrar={() => setCompartiendo(false)} />}
    </header>
  );
}
