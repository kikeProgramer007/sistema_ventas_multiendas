import { useState } from 'react';
import { NavLink, useLocation, useMatch } from 'react-router';
import { SECCIONES, type GrupoMenu, type SeccionMenu } from '@/config/navegacion';
import { useAuth } from '@/features/auth/AuthContext';

interface Props {
  minimizado: boolean;
  fijo: boolean;
  compacto: boolean;
  submenuHover: boolean;
  activoAlterno: boolean;
  abiertoMovil: boolean;
  onAlternarMinimizado: () => void;
  onNavegar: () => void;
}

export function Sidebar({ minimizado, fijo, compacto, submenuHover, activoAlterno, abiertoMovil, onAlternarMinimizado, onNavegar }: Props) {
  const { puede } = useAuth();
  const grupos = agrupar(SECCIONES.filter((s) => !s.oculta && puede(s.permiso)));

  const clases = ['sidebar', 'responsive', fijo && 'sidebar-fixed', compacto && 'compact', minimizado && 'menu-min', abiertoMovil && 'display']
    .filter(Boolean)
    .join(' ');

  // Clases de Ace por ítem: "hover" (Submenu on Hover) y "highlight" (Alt. Active Item).
  const extra = [submenuHover && 'hover', activoAlterno && 'highlight'].filter(Boolean).join(' ');

  return (
    <aside id="sidebar" className={clases} aria-label="Navegación principal">
      <ul className="nav nav-list">
        {grupos.map(([grupo, items]) => (
          <GrupoItems key={grupo} grupo={grupo} items={items} extra={extra} onNavegar={onNavegar} />
        ))}
      </ul>
      <div className="sidebar-toggle sidebar-collapse">
        <button
          type="button"
          className="sidebar-collapse-button"
          aria-label={minimizado ? 'Expandir menú lateral' : 'Contraer menú lateral'}
          aria-expanded={!minimizado}
          onClick={onAlternarMinimizado}
        >
          <i className={`ace-icon fa fa-angle-double-${minimizado ? 'right' : 'left'}`} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

/** Un ítem del menú, o un submenú con sus ítems (ej: Catálogos). */
type Item = { tipo: 'seccion'; seccion: SeccionMenu } | { tipo: 'submenu'; titulo: string; icono: string; secciones: SeccionMenu[] };

function GrupoItems({ grupo, items, extra, onNavegar }: { grupo: GrupoMenu; items: Item[]; extra: string; onNavegar: () => void }) {
  return (
    <>
      {grupo !== 'General' && (
        <li className="nav-grupo" aria-hidden="true">
          {grupo}
        </li>
      )}
      {items.map((it) =>
        it.tipo === 'seccion' ? (
          <ItemMenu key={it.seccion.ruta} seccion={it.seccion} extra={extra} onNavegar={onNavegar} />
        ) : (
          <Submenu key={it.titulo} item={it} extra={extra} onNavegar={onNavegar} />
        ),
      )}
    </>
  );
}

// Ace espera <li class="active"><a>…</a></li>, por eso el estado activo va en el <li>.
// Las secciones aún no migradas se muestran atenuadas.
function ItemMenu({ seccion, extra, onNavegar, dentro }: { seccion: SeccionMenu; extra: string; onNavegar: () => void; dentro?: boolean }) {
  const activo = useMatch({ path: seccion.ruta, end: true }) !== null;
  const clases = [activo && 'active', !seccion.disponible && 'menu-pendiente', extra].filter(Boolean).join(' ');
  return (
    <li className={clases || undefined}>
      <NavLink
        to={seccion.ruta}
        end
        replace
        title={seccion.disponible ? seccion.titulo : `${seccion.titulo} (próximamente)`}
        onClick={onNavegar}
      >
        <i className={`menu-icon fa fa-${dentro ? 'caret-right' : seccion.icono}`} aria-hidden="true" />
        {dentro ? seccion.titulo : <span className="menu-text">{seccion.titulo}</span>}
      </NavLink>
      {dentro && <b className="arrow" />}
    </li>
  );
}

// Submenú desplegable de Ace: <li class="open"><a class="dropdown-toggle">…</a><ul class="submenu">…</ul></li>.
// Se abre solo si la página actual está adentro; con clic se abre o cierra.
function Submenu({ item, extra, onNavegar }: { item: Extract<Item, { tipo: 'submenu' }>; extra: string; onNavegar: () => void }) {
  const { pathname } = useLocation();
  const contieneActiva = item.secciones.some((s) => s.ruta === pathname);
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const visible = abierto ?? contieneActiva;
  const clases = [visible && 'open', contieneActiva && 'active', extra].filter(Boolean).join(' ');
  return (
    <li className={clases || undefined}>
      <a
        href="#"
        className="dropdown-toggle"
        aria-expanded={visible}
        onClick={(e) => {
          e.preventDefault();
          setAbierto(!visible);
        }}
      >
        <i className={`menu-icon fa fa-${item.icono}`} aria-hidden="true" />
        <span className="menu-text">{item.titulo}</span>
        <b className="arrow fa fa-angle-down" aria-hidden="true" />
      </a>
      <b className="arrow" />
      <ul className={`submenu${visible ? ' nav-show' : ''}`} style={{ display: visible ? 'block' : undefined }}>
        {item.secciones.map((s) => (
          <ItemMenu key={s.ruta} seccion={s} extra={extra} onNavegar={onNavegar} dentro />
        ))}
      </ul>
    </li>
  );
}

// Agrupa conservando el orden en que aparecen en SECCIONES; las de un mismo submenú van juntas.
function agrupar(secciones: SeccionMenu[]): [GrupoMenu, Item[]][] {
  const mapa = new Map<GrupoMenu, Item[]>();
  for (const s of secciones) {
    const items = mapa.get(s.grupo) ?? [];
    if (s.submenu) {
      const existente = items.find((i): i is Extract<Item, { tipo: 'submenu' }> => i.tipo === 'submenu' && i.titulo === s.submenu!.titulo);
      if (existente) existente.secciones.push(s);
      else items.push({ tipo: 'submenu', titulo: s.submenu.titulo, icono: s.submenu.icono, secciones: [s] });
    } else {
      items.push({ tipo: 'seccion', seccion: s });
    }
    mapa.set(s.grupo, items);
  }
  return [...mapa.entries()];
}
