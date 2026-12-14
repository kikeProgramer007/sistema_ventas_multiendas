import { MiniBarras } from './graficos/MiniBarras';
import { PorcentajeCircular } from './graficos/PorcentajeCircular';
import { Tooltip } from './Tooltip';

// Indicador "infobox" de Ace. Si recibe onClick funciona como filtro (resaltado cuando está activo).
export type ColorInfobox = 'blue' | 'blue2' | 'green' | 'orange' | 'red' | 'pink' | 'purple' | 'grey' | 'brown';

interface Props {
  /** Ícono (no se usa si hay `porcentaje` o `barras`). */
  icono?: string;
  /** Círculo de porcentaje en lugar del ícono (Easy Pie Chart de Ace). */
  porcentaje?: number;
  /** Mini barras en lugar del ícono (sparkline de Ace). */
  barras?: { valores: number[]; titulos?: string[] };
  valor: number | string | undefined;
  titulo: string;
  color: ColorInfobox;
  detalle?: string;
  /** Explica qué significa el indicador (tooltip Ace al pasar el mouse). */
  ayuda?: string;
  activo?: boolean;
  onClick?: () => void;
}

export function Infobox({ icono, porcentaje, barras, valor, titulo, color, detalle, ayuda, activo, onClick }: Props) {
  const contenido = (
    <>
      {porcentaje !== undefined ? (
        <div className="infobox-progress">
          <PorcentajeCircular porcentaje={porcentaje} />
        </div>
      ) : barras ? (
        <div className="infobox-chart">
          <MiniBarras valores={barras.valores} titulos={barras.titulos} />
        </div>
      ) : (
        <div className="infobox-icon">
          <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" />
        </div>
      )}
      <div className="infobox-data">
        <span className="infobox-data-number">
          {valor ?? <i className="fa fa-spinner fa-spin cargando-valor" aria-label="Cargando" />}
        </span>
        <div className="infobox-content">{titulo}</div>
      </div>
      {detalle && <div className="stat stat-important infobox-detalle">{detalle}</div>}
    </>
  );

  const clases = `infobox infobox-${color}${activo ? ' infobox-activo' : ''}`;
  const card = !onClick ? (
    <div className={clases}>{contenido}</div>
  ) : (
    <button type="button" className={`${clases} infobox-boton`} aria-pressed={!!activo} onClick={onClick}>
      {contenido}
    </button>
  );

  return (
    <Tooltip texto={ayuda} bloque>
      {card}
    </Tooltip>
  );
}
