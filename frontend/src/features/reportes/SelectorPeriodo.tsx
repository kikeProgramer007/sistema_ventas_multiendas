import { diaLargo, NOMBRES_PERIODO } from './periodos';
import type { usePeriodo } from './usePeriodo';
import { CampoRangoFechas } from '@/shared/components/CampoFecha';

type EstadoPeriodo = ReturnType<typeof usePeriodo>;

export function SelectorPeriodo({ estado, cargando, children, incluirHoy }: { incluirHoy?: boolean; estado: EstadoPeriodo; cargando?: boolean; children?: React.ReactNode }) {
  const { periodo, setPeriodo, rango, setRango, desde, hasta } = estado;
  return (
    <div className="filtros-reporte">
      <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Período">
        {(['hoy', '7dias', '30dias', 'mes', 'rango'] as const).filter((p) => incluirHoy || p !== 'hoy').map((p) => (
          <button key={p} type="button" className={`btn ${periodo === p ? 'btn-primary' : 'btn-default'}`} aria-pressed={periodo === p}
            onClick={() => { if (p === 'rango') setRango({ desde, hasta }); setPeriodo(p); }}>
            {NOMBRES_PERIODO[p]}
          </button>
        ))}
      </div>
      {periodo === 'rango' && (
        <div className="filtro-rango">
          <CampoRangoFechas tamano="sm" desde={rango.desde} hasta={rango.hasta} onCambiar={setRango} />
        </div>
      )}
      <span className="periodo-texto">
        {`${diaLargo(desde)} — ${diaLargo(hasta)}`}
        {cargando && <i className="fa fa-spinner fa-spin" aria-hidden="true" />}
      </span>
      {children}
    </div>
  );
}
