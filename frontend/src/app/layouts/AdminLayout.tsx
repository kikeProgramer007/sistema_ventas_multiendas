import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { seccionPorRuta } from '@/config/navegacion';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { AjustesAcePanel } from './AjustesAce';
import { useAjustesAce } from '@/shared/utils/ajustesAce';
import { LimiteError } from '@/shared/components/LimiteError';
import { useAplicarSonidos } from '@/features/configuracion/sonidos/hooks';
import { AvisoCajaDiaAnterior } from '@/features/caja/AvisoCajaDiaAnterior';
import { useLicencia } from '@/features/licencia/hooks';
import { BarraPrueba } from '@/features/licencia/BarraPrueba';
import { PantallaBloqueo } from '@/features/licencia/PantallaBloqueo';
import { AvisoVersion } from '@/features/actualizaciones/AvisoVersion';
import { AvisoPerfil } from '@/features/tienda/AvisoPerfil';

const CLAVE_MENU_MINIMIZADO = 'farmacia.menuMinimizado';
/** Pantallas que al entrar contraen el menú lateral para dar más ancho (sin cambiar la preferencia guardada). */
const RUTAS_MENU_CONTRAIDO = ['/ventas/nueva'];

function leerMinimizado(): boolean {
  try {
    return localStorage.getItem(CLAVE_MENU_MINIMIZADO) === '1';
  } catch {
    return false;
  }
}

// Estructura del panel: barra superior + menú lateral + migas + título + contenido.
export function AdminLayout() {
  const { pathname, search } = useLocation();
  const seccion = seccionPorRuta(pathname);
  const [minimizadoGuardado, setMinimizado] = useState(leerMinimizado);
  // En Nueva venta el menú entra contraído; si el usuario lo abre ahí, vale solo mientras siga en esa pantalla.
  const contraerAqui = RUTAS_MENU_CONTRAIDO.includes(pathname);
  const [abiertoAqui, setAbiertoAqui] = useState(false);
  useEffect(() => setAbiertoAqui(false), [pathname]);
  const minimizado = contraerAqui ? !abiertoAqui : minimizadoGuardado;
  const [menuMovil, setMenuMovil] = useState(false);
  const [anio] = useState(() => new Date().getFullYear());
  const { ajustes, cambiar, cambiarSkin, restablecer } = useAjustesAce();
  useAplicarSonidos(); // los sonidos del sistema suenan en todas las pantallas
  const { data: licencia } = useLicencia();
  const bloqueado = licencia?.estado === 'vencida';

  const alternarMinimizado = () => {
    if (contraerAqui) {
      setAbiertoAqui((v) => !v);
      return;
    }
    setMinimizado((v) => {
      try {
        localStorage.setItem(CLAVE_MENU_MINIMIZADO, v ? '0' : '1');
      } catch {
        /* sin almacenamiento */
      }
      return !v;
    });
  };

  return (
    <div className={`${ajustes.skin} pharmacy-app tema-compacto`}>
      <a href="#main-content" className="skip-link">
        Ir al contenido principal
      </a>
      <Navbar fija={ajustes.barraFija} contenedor={ajustes.contenedor} bloqueado={bloqueado} onAlternarMenuMovil={() => setMenuMovil((v) => !v)} />
      {bloqueado && licencia ? (
        // Terminó la prueba: solo la pantalla para activar (los datos siguen guardados).
        <div className={`main-container${ajustes.contenedor ? ' container' : ''}`} id="main-container">
          <main className="main-content" id="main-content" tabIndex={-1}>
            <PantallaBloqueo licencia={licencia} />
          </main>
        </div>
      ) : (
      <div className={`main-container${ajustes.contenedor ? ' container' : ''}`} id="main-container">
        <Sidebar
          minimizado={minimizado}
          fijo={ajustes.menuFijo}
          compacto={ajustes.menuCompacto && !minimizado}
          submenuHover={ajustes.submenuHover}
          activoAlterno={ajustes.activoAlterno}
          abiertoMovil={menuMovil}
          onAlternarMinimizado={alternarMinimizado}
          onNavegar={() => setMenuMovil(false)}
        />
        {menuMovil && <div className="sidebar-fondo" aria-hidden="true" onClick={() => setMenuMovil(false)} />}
        <main className="main-content" id="main-content" tabIndex={-1}>
          <div className="main-content-inner">
            <AjustesAcePanel ajustes={ajustes} onCambiar={cambiar} onCambiarSkin={cambiarSkin} onRestablecer={restablecer} />
            <div className="page-content">
              {seccion && !seccion.sinEncabezado && (
                <div className={`page-bar${ajustes.migasFijas ? ' migas-fijas' : ''}`}>
                  <div className="page-bar-titulo">
                    <h1>{seccion.titulo}</h1>
                    {seccion.descripcion && <span className="page-bar-desc">{seccion.descripcion}</span>}
                  </div>
                  <ol className="breadcrumb page-bar-migas" aria-label="Ruta de navegación">
                    <li>
                      <Link to="/" replace>
                        <i className="ace-icon fa fa-home" aria-hidden="true" /> Inicio
                      </Link>
                    </li>
                    {seccion.ruta !== '/' && (
                      <li className="active" aria-current="page">
                        {seccion.titulo}
                      </li>
                    )}
                  </ol>
                </div>
              )}
              <AvisoVersion />
              <AvisoPerfil />
              {licencia && <BarraPrueba licencia={licencia} />}
              <AvisoCajaDiaAnterior />
              <LimiteError key={pathname + search}>
                <Outlet />
              </LimiteError>
            </div>
            <footer className="pharmacy-footer">
              <span>
                <i className="fa fa-plus-square" aria-hidden="true" /> BITSYS Comercial
              </span>
              <span>Gestión comercial · {anio}</span>
            </footer>
          </div>
        </main>
      </div>
      )}
    </div>
  );
}
