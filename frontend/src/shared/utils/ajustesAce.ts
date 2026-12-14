import { useCallback, useEffect, useState } from 'react';

// Panel de ajustes de Ace ("Choose Skin", "Fixed Sidebar", …), guardado por navegador.
export type Skin = 'skin-verde' | 'no-skin' | 'skin-1' | 'skin-2' | 'skin-3';

// "skin-verde" es el tema propio del sistema (styles/tema-verde.css); los demás son los de Ace.
export const SKINS: { skin: Skin; color: string; nombre: string }[] = [
  { skin: 'skin-verde', color: '#0F5A44', nombre: 'Verde farmacia (predeterminado)' },
  { skin: 'no-skin', color: '#438EB9', nombre: 'Azul' },
  { skin: 'skin-1', color: '#222A2D', nombre: 'Oscuro' },
  { skin: 'skin-2', color: '#C6487E', nombre: 'Rosado' },
  { skin: 'skin-3', color: '#D0D0D0', nombre: 'Gris' },
];

export interface AjustesAce {
  skin: Skin;
  barraFija: boolean; // Fixed Navbar
  menuFijo: boolean; // Fixed Sidebar
  migasFijas: boolean; // Fixed Breadcrumbs
  rtl: boolean; // Right To Left
  contenedor: boolean; // Inside .container
  submenuHover: boolean; // Submenu on Hover
  menuCompacto: boolean; // Compact Sidebar
  activoAlterno: boolean; // Alt. Active Item
}

export type ClaveAjuste = Exclude<keyof AjustesAce, 'skin'>;

// Tema verde, barra y menú fijos.
export const AJUSTES_PREDETERMINADOS: AjustesAce = {
  skin: 'skin-verde',
  barraFija: true,
  menuFijo: true,
  migasFijas: false,
  rtl: false,
  contenedor: false,
  submenuHover: false,
  menuCompacto: false,
  activoAlterno: false,
};

const CLAVE = 'farmacia.ajustesAce2';
const CLAVE_ANTERIOR = 'farmacia.ajustesAce'; // antes del tema verde

export function leerAjustes(): AjustesAce {
  try {
    let guardado = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Partial<AjustesAce> | null;
    if (!guardado) {
      // Ajustes guardados antes del tema verde: se conservan, pero el gris (el único que existía
      // como predeterminado) pasa al verde, que es el nuevo predeterminado.
      guardado = JSON.parse(localStorage.getItem(CLAVE_ANTERIOR) ?? '{}') as Partial<AjustesAce>;
      if (guardado.skin === 'skin-3') delete guardado.skin;
    }
    const ajustes = { ...AJUSTES_PREDETERMINADOS, ...guardado };
    if (!SKINS.some((s) => s.skin === ajustes.skin)) ajustes.skin = AJUSTES_PREDETERMINADOS.skin;
    return ajustes;
  } catch {
    return AJUSTES_PREDETERMINADOS;
  }
}

function guardar(ajustes: AjustesAce) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(ajustes));
  } catch {
    /* sin almacenamiento: el ajuste dura hasta recargar */
  }
}

// Mismas dependencias que el JS de Ace (ace.settingFunction):
// - menú fijo  → barra fija;     barra no fija → menú y migas no fijos
// - migas fijas → menú fijo;     menú no fijo  → migas no fijas
// - compacto   → submenú hover;  sin hover     → sin compacto
export function aplicarCambio(a: AjustesAce, clave: ClaveAjuste, valor: boolean): AjustesAce {
  const n = { ...a, [clave]: valor };
  if (clave === 'menuFijo' && valor) n.barraFija = true;
  if (clave === 'menuFijo' && !valor) n.migasFijas = false;
  if (clave === 'barraFija' && !valor) {
    n.menuFijo = false;
    n.migasFijas = false;
  }
  if (clave === 'migasFijas' && valor) {
    n.menuFijo = true;
    n.barraFija = true;
  }
  if (clave === 'menuCompacto' && valor) n.submenuHover = true;
  if (clave === 'submenuHover' && !valor) n.menuCompacto = false;
  return n;
}

/** Marca el tema en <html data-skin="…">. Se llama al arrancar (main.tsx) y al cambiarlo. */
export function aplicarSkin(skin: Skin) {
  document.documentElement.dataset.skin = skin;
}

export function useAjustesAce() {
  const [ajustes, setAjustes] = useState(leerAjustes);

  // El tema va también en <html>: así alcanza a modales, calendarios y avisos (se dibujan fuera del layout).
  useEffect(() => {
    aplicarSkin(ajustes.skin);
  }, [ajustes.skin]);

  // RTL va en <html>/<body>, como en Ace (afecta también modales y avisos).
  useEffect(() => {
    document.documentElement.setAttribute('dir', ajustes.rtl ? 'rtl' : 'ltr');
    document.body.classList.toggle('rtl', ajustes.rtl);
    return () => {
      document.documentElement.setAttribute('dir', 'ltr');
      document.body.classList.remove('rtl');
    };
  }, [ajustes.rtl]);

  const cambiar = useCallback((clave: ClaveAjuste, valor: boolean) => {
    setAjustes((a) => {
      const n = aplicarCambio(a, clave, valor);
      guardar(n);
      return n;
    });
  }, []);

  const cambiarSkin = useCallback((skin: Skin) => {
    setAjustes((a) => {
      const n = { ...a, skin };
      guardar(n);
      return n;
    });
  }, []);

  const restablecer = useCallback(() => {
    guardar(AJUSTES_PREDETERMINADOS);
    setAjustes(AJUSTES_PREDETERMINADOS);
  }, []);

  return { ajustes, cambiar, cambiarSkin, restablecer };
}
