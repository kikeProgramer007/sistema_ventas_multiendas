import { useEffect, useRef, useState } from 'react';
import { SKINS, type AjustesAce, type ClaveAjuste, type Skin } from '@/shared/utils/ajustesAce';
import { useTema } from '@/shared/utils/tema';

interface Props {
  ajustes: AjustesAce;
  onCambiar: (clave: ClaveAjuste, valor: boolean) => void;
  onCambiarSkin: (skin: Skin) => void;
  onRestablecer: () => void;
}

const COLUMNA_1: [ClaveAjuste, string][] = [
  ['barraFija', 'Barra superior fija'],
  ['menuFijo', 'Menú lateral fijo'],
  ['migasFijas', 'Encabezado fijo'],
  ['rtl', 'Derecha a izquierda (rtl)'],
  ['contenedor', 'Dentro de .container'],
];
const COLUMNA_2: [ClaveAjuste, string][] = [
  ['submenuHover', 'Submenú al pasar el mouse'],
  ['menuCompacto', 'Menú compacto'],
  ['activoAlterno', 'Ítem activo alterno'],
];

// Panel de ajustes de la plantilla Ace (engranaje naranja a la derecha), con su mismo marcado.
export function AjustesAcePanel({ ajustes, onCambiar, onCambiarSkin, onRestablecer }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [paleta, setPaleta] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { tema, cambiar: cambiarTema } = useTema();
  const actual = SKINS.find((s) => s.skin === ajustes.skin) ?? SKINS[0];

  // Se cierra al hacer clic fuera o con Escape.
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        setAbierto(false);
        setPaleta(false);
      }
    };
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false);
        setPaleta(false);
      }
    };
    document.addEventListener('mousedown', alClic);
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('mousedown', alClic);
      document.removeEventListener('keydown', alTecla);
    };
  }, [abierto]);

  const casilla = ([clave, texto]: [ClaveAjuste, string]) => (
    <div className="ace-settings-item" key={clave}>
      <input
        type="checkbox"
        className="ace ace-checkbox-2"
        id={`ajuste-${clave}`}
        checked={ajustes[clave]}
        onChange={(e) => onCambiar(clave, e.target.checked)}
      />
      <label className="lbl" htmlFor={`ajuste-${clave}`}>
        {' '}
        {texto}
      </label>
    </div>
  );

  return (
    <div className="ace-settings-container" id="ace-settings-container" ref={ref}>
      <button
        type="button"
        className={`btn btn-app btn-xs btn-warning ace-settings-btn${abierto ? ' open' : ''}`}
        id="ace-settings-btn"
        title="Ajustes de apariencia"
        aria-label="Ajustes de apariencia"
        aria-expanded={abierto}
        aria-controls="ace-settings-box"
        onClick={() => setAbierto((v) => !v)}
      >
        <i className="ace-icon fa fa-cog bigger-130" aria-hidden="true" />
      </button>

      <div className={`ace-settings-box clearfix${abierto ? ' open' : ''}`} id="ace-settings-box" aria-hidden={!abierto}>
        <div className="pull-left width-50">
          <div className="ace-settings-item">
            <div className="pull-left">
              <div className={`dropdown dropdown-colorpicker${paleta ? ' open' : ''}`}>
                <a
                  href="#"
                  className="dropdown-toggle"
                  aria-haspopup="true"
                  aria-expanded={paleta}
                  aria-label={`Tema de colores: ${actual.nombre}`}
                  onClick={(e) => {
                    e.preventDefault();
                    setPaleta((v) => !v);
                  }}
                >
                  <span className="btn-colorpicker" style={{ backgroundColor: actual.color }} />
                </a>
                <ul className="dropdown-menu dropdown-caret">
                  {SKINS.map((s) => (
                    <li key={s.skin}>
                      <a
                        href="#"
                        className={`colorpick-btn${s.skin === ajustes.skin ? ' selected' : ''}`}
                        style={{ backgroundColor: s.color }}
                        title={s.nombre}
                        aria-label={s.nombre}
                        onClick={(e) => {
                          e.preventDefault();
                          onCambiarSkin(s.skin);
                          setPaleta(false);
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <span>&nbsp; Elegir tema</span>
          </div>
          {COLUMNA_1.map(casilla)}
        </div>

        <div className="pull-left width-50">
          <div className="ace-settings-item">
            <input
              type="checkbox"
              className="ace ace-checkbox-2"
              id="ajuste-modoOscuro"
              checked={tema === 'oscuro'}
              onChange={(e) => cambiarTema(e.target.checked ? 'oscuro' : 'claro')}
            />
            <label className="lbl" htmlFor="ajuste-modoOscuro">
              {' '}
              <i className="ace-icon fa fa-moon-o" aria-hidden="true" /> Modo oscuro
            </label>
          </div>
          {COLUMNA_2.map(casilla)}
          <div className="ace-settings-item">
            <a
              href="#"
              className="restablecer-ajustes"
              onClick={(e) => {
                e.preventDefault();
                onRestablecer();
                cambiarTema('claro');
              }}
            >
              <i className="ace-icon fa fa-undo" aria-hidden="true" /> Restablecer
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
