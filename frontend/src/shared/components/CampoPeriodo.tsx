import { useEffect, useRef, useState } from 'react';
import { CampoRangoFechas } from './CampoFecha';
import { CapaFlotante } from './CapaFlotante';
import { NOMBRES_PERIODO, PERIODOS, textoPeriodo, type Periodo } from '@/shared/utils/periodos';

/**
 * Campo "Período" compacto: muestra el período elegido y al hacer clic abre los atajos
 * (Hoy, Esta semana, Este mes…) y un rango de fechas a medida.
 */
export function CampoPeriodo({ valor, onCambiar, id }: { valor: Periodo; onCambiar: (p: Periodo) => void; id?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [rango, setRango] = useState(() => ({ desde: valor.desde || PERIODOS.hoy().desde, hasta: valor.hasta || PERIODOS.hoy().hasta }));
  const caja = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Cierra al hacer clic afuera (el calendario se dibuja aparte: sus clics no cuentan como "afuera").
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      const destino = e.target as HTMLElement;
      if (!caja.current?.contains(destino) && !panel.current?.contains(destino) && !destino.closest('.popup-fecha')) setAbierto(false);
    };
    const alTecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', alClic);
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('mousedown', alClic);
      document.removeEventListener('keydown', alTecla);
    };
  }, [abierto]);

  const elegir = (p: Periodo) => {
    onCambiar(p);
    setAbierto(false);
  };

  return (
    <div ref={caja} className={`campo-periodo dropdown${abierto ? ' open' : ''}`}>
      <span className="input-icon input-icon-right block">
        <input
          id={id}
          readOnly
          className="form-control input-sm"
          value={textoPeriodo(valor)}
          onClick={() => {
            if (!abierto) setRango({ desde: valor.desde || PERIODOS.hoy().desde, hasta: valor.hasta || PERIODOS.hoy().hasta });
            setAbierto((v) => !v);
          }}
          aria-haspopup="true"
          aria-expanded={abierto}
        />
        <i className="ace-icon fa fa-calendar" aria-hidden="true" />
      </span>
      {abierto && (
        <CapaFlotante ancla={caja} refCapa={panel} className="dropdown-menu periodo-menu">
          <div role="dialog" aria-label="Elegir período">
            <div className="periodo-atajos">
              {(Object.keys(PERIODOS) as (keyof typeof PERIODOS)[]).map((k) => (
                <button key={k} type="button" className="btn btn-xs btn-white btn-default" onClick={() => elegir(PERIODOS[k]())}>
                  {NOMBRES_PERIODO[k]}
                </button>
              ))}
            </div>
            <div className="periodo-rango">
              <small>Rango de fechas</small>
              <CampoRangoFechas tamano="sm" desde={rango.desde} hasta={rango.hasta} onCambiar={setRango} />
              <button type="button" className="btn btn-xs btn-primary btn-block" onClick={() => elegir(rango)}>
                <i className="ace-icon fa fa-check" aria-hidden="true" /> Usar este rango
              </button>
            </div>
          </div>
        </CapaFlotante>
      )}
    </div>
  );
}
