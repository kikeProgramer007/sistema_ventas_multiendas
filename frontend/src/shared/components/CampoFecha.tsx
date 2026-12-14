import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { dentro, dos, fechaDeIso, isoDeFecha, isoDeTexto, textoDeIso } from '@/shared/utils/fechaLocal';

// Selectores de fecha con el aspecto del datepicker de Ace (bootstrap-datepicker), hechos en React:
// mismo marcado y mismo CSS de la plantilla, sin jQuery.
//  - CampoFecha:        dd/mm/aaaa                      valor "2026-11-29"
//  - CampoRangoFechas:  desde ⇄ hasta                   valor { desde, hasta }
//  - CampoFechaHora:    dd/mm/aaaa hh:mm                valor "2026-11-29T20:00" (hora local)
// Se puede escribir la fecha o elegirla en el calendario (clic en el campo, en el ícono o Alt+↓).

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

// ───────── Calendario (marcado de bootstrap-datepicker) ─────────

interface PropsCalendario {
  valor: string;
  min?: string;
  max?: string;
  /** Para resaltar el rango elegido (CampoRangoFechas). */
  rango?: { desde: string; hasta: string };
  onElegir: (iso: string) => void;
  onLimpiar?: () => void;
  pie?: ReactNode;
}

function Calendario({ valor, min, max, rango, onElegir, onLimpiar, pie }: PropsCalendario) {
  const [hoy] = useState(() => isoDeFecha(new Date())); // se calcula al abrir el calendario
  const base = fechaDeIso(valor) ?? fechaDeIso(hoy)!;
  const [vista, setVista] = useState<'dias' | 'meses' | 'anios'>('dias');
  const [mes, setMes] = useState(() => new Date(base.getFullYear(), base.getMonth(), 1));
  const anio = mes.getFullYear();
  const mover = (delta: number) =>
    setMes((m) => (vista === 'dias' ? new Date(m.getFullYear(), m.getMonth() + delta, 1) : new Date(m.getFullYear() + delta * (vista === 'meses' ? 1 : 10), m.getMonth(), 1)));

  // Cabecera común: « Noviembre 2026 »
  const cabecera = (titulo: string, siguiente: 'meses' | 'anios' | null) => (
    <tr>
      <th className="prev" role="button" aria-label="Anterior" onClick={() => mover(-1)}>
        «
      </th>
      <th colSpan={5} className="datepicker-switch" role="button" onClick={() => siguiente && setVista(siguiente)}>
        {titulo}
      </th>
      <th className="next" role="button" aria-label="Siguiente" onClick={() => mover(1)}>
        »
      </th>
    </tr>
  );

  const pieComun = (
    <tfoot>
      <tr>
        <th colSpan={7} className={`today${dentro(hoy, min, max) ? '' : ' disabled'}`} role="button" style={{ display: 'table-cell' }}
          onClick={() => dentro(hoy, min, max) && onElegir(hoy)}>
          Hoy
        </th>
      </tr>
      {onLimpiar && (
        <tr>
          <th colSpan={7} className="clear" role="button" style={{ display: 'table-cell' }} onClick={onLimpiar}>
            Limpiar
          </th>
        </tr>
      )}
    </tfoot>
  );

  if (vista === 'meses') {
    return (
      <div className="datepicker-months" style={{ display: 'block' }}>
        <table className="table-condensed">
          <thead>{cabecera(String(anio), 'anios')}</thead>
          <tbody>
            <tr>
              <td colSpan={7}>
                {MESES_CORTOS.map((nombre, i) => {
                  const activo = base.getFullYear() === anio && base.getMonth() === i;
                  const fuera = (min && `${anio}-${dos(i + 1)}-31` < min) || (max && `${anio}-${dos(i + 1)}-01` > max);
                  return (
                    <span key={nombre} role="button" className={`month${activo ? ' active' : ''}${fuera ? ' disabled' : ''}`}
                      onClick={() => !fuera && (setMes(new Date(anio, i, 1)), setVista('dias'))}>
                      {nombre}
                    </span>
                  );
                })}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  if (vista === 'anios') {
    const inicio = Math.floor(anio / 10) * 10;
    return (
      <div className="datepicker-years" style={{ display: 'block' }}>
        <table className="table-condensed">
          <thead>{cabecera(`${inicio}-${inicio + 9}`, null)}</thead>
          <tbody>
            <tr>
              <td colSpan={7}>
                {Array.from({ length: 12 }, (_, i) => inicio - 1 + i).map((a) => {
                  const fuera = (min && `${a}-12-31` < min) || (max && `${a}-01-01` > max);
                  const extremo = a < inicio || a > inicio + 9;
                  return (
                    <span key={a} role="button" className={`year${a === base.getFullYear() ? ' active' : ''}${extremo ? ' old' : ''}${fuera ? ' disabled' : ''}`}
                      onClick={() => !fuera && (setMes(new Date(a, mes.getMonth(), 1)), setVista('meses'))}>
                      {a}
                    </span>
                  );
                })}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  // Días: 6 semanas que empiezan en lunes.
  const primero = new Date(anio, mes.getMonth(), 1);
  const desplazamiento = (primero.getDay() + 6) % 7;
  const dias = Array.from({ length: 42 }, (_, i) => new Date(anio, mes.getMonth(), 1 - desplazamiento + i));
  return (
    <div className="datepicker-days" style={{ display: 'block' }}>
      <table className="table-condensed">
        <thead>
          {cabecera(`${MESES[mes.getMonth()]} ${anio}`, 'meses')}
          <tr>
            {DIAS.map((d) => (
              <th key={d} className="dow">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 6 }, (_, semana) => (
            <tr key={semana}>
              {dias.slice(semana * 7, semana * 7 + 7).map((d) => {
                const iso = isoDeFecha(d);
                const habilitado = dentro(iso, min, max);
                const enRango = rango?.desde && rango.hasta && iso >= rango.desde && iso <= rango.hasta;
                const clases = [
                  'day',
                  d.getMonth() < mes.getMonth() || d.getFullYear() < anio ? 'old' : '',
                  d.getMonth() > mes.getMonth() || d.getFullYear() > anio ? 'new' : '',
                  iso === hoy ? 'today' : '',
                  enRango ? 'range' : '',
                  iso === valor ? 'active' : '',
                  habilitado ? '' : 'disabled',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <td key={iso} className={clases} role="button" aria-label={textoDeIso(iso)} aria-disabled={!habilitado || undefined}
                    onClick={() => habilitado && onElegir(iso)}>
                    {d.getDate()}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {pieComun}
      </table>
      {pie}
    </div>
  );
}

// ───────── Capa flotante (se dibuja en <body> para no quedar cortada en tablas o modales) ─────────

function usePopup(ancla: RefObject<HTMLElement | null>, abierto: boolean, onCerrar: () => void) {
  const capa = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; arriba: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!abierto) return;
    const ubicar = () => {
      const r = ancla.current?.getBoundingClientRect();
      if (!r) return;
      const alto = capa.current?.offsetHeight ?? 300;
      const ancho = capa.current?.offsetWidth ?? 250;
      const arriba = r.bottom + alto + 8 > window.innerHeight && r.top - alto - 8 > 0;
      setPos({ top: arriba ? r.top - alto - 8 : r.bottom + 6, left: Math.max(4, Math.min(r.left, window.innerWidth - ancho - 4)), arriba });
    };
    ubicar();
    const cuadro = requestAnimationFrame(ubicar); // ya con el tamaño real de la capa
    window.addEventListener('scroll', ubicar, true);
    window.addEventListener('resize', ubicar);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener('scroll', ubicar, true);
      window.removeEventListener('resize', ubicar);
    };
  }, [abierto, ancla]);

  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!capa.current?.contains(t) && !ancla.current?.contains(t)) onCerrar();
    };
    const alTecla = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onCerrar();
    document.addEventListener('mousedown', alClic);
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('mousedown', alClic);
      document.removeEventListener('keydown', alTecla);
    };
  }, [abierto, ancla, onCerrar]);

  const render = (contenido: ReactNode) =>
    abierto
      ? createPortal(
          <div
            ref={capa}
            className={`datepicker datepicker-dropdown dropdown-menu popup-fecha datepicker-orient-left ${pos?.arriba ? 'datepicker-orient-top' : 'datepicker-orient-bottom'}`}
            style={{ display: 'block', position: 'fixed', top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
            // Que el clic en el calendario no le quite el foco al campo (salvo en las listas de hora y minutos).
            onMouseDown={(e) => {
              if (!(e.target as HTMLElement).closest('select')) e.preventDefault();
            }}
          >
            {contenido}
          </div>,
          document.body,
        )
      : null;
  return render;
}

// ───────── Entrada de fecha (base de los tres campos) ─────────

interface PropsEntrada {
  id?: string;
  valor: string;
  onCambiar: (iso: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  /** false = no se puede dejar vacío (vuelve a la fecha anterior). */
  permitirVacio?: boolean;
  rango?: { desde: string; hasta: string };
  /** Ancla del calendario (el input-group completo). */
  ancla: RefObject<HTMLElement | null>;
  abierto: boolean;
  setAbierto: (v: boolean) => void;
}

function EntradaFecha({ id, valor, onCambiar, min, max, disabled, placeholder = 'dd/mm/aaaa', ariaLabel, permitirVacio = true, rango, ancla, abierto, setAbierto }: PropsEntrada) {
  const [escrito, setEscrito] = useState<string | null>(null); // texto mientras se escribe
  const texto = escrito ?? textoDeIso(valor);
  const cerrar = () => setAbierto(false);
  const popup = usePopup(ancla, abierto, cerrar);

  // Al salir del campo (o Enter) se interpreta lo escrito; si no es válido, vuelve al valor anterior.
  const confirmar = () => {
    if (escrito === null) return;
    const iso = isoDeTexto(escrito);
    setEscrito(null);
    if (iso === '' && permitirVacio) onCambiar('');
    else if (iso && dentro(iso, min, max)) onCambiar(iso);
  };

  const alTecla = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirmar();
      cerrar();
    } else if (e.key === 'ArrowDown' && (e.altKey || !abierto)) {
      e.preventDefault();
      setAbierto(true);
    } else if (e.key === 'Tab') cerrar();
  };

  return (
    <>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className="form-control"
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        disabled={disabled}
        value={texto}
        onChange={(e) => setEscrito(e.target.value)}
        onClick={() => setAbierto(true)}
        onBlur={confirmar}
        onKeyDown={alTecla}
      />
      {popup(
        <Calendario
          key={valor}
          valor={valor}
          min={min}
          max={max}
          rango={rango}
          onElegir={(iso) => {
            setEscrito(null);
            onCambiar(iso);
            cerrar();
          }}
          onLimpiar={permitirVacio && valor ? () => (setEscrito(null), onCambiar(''), cerrar()) : undefined}
        />,
      )}
    </>
  );
}

// ───────── Campos públicos ─────────

interface PropsCampoFecha {
  id?: string;
  valor: string;
  onCambiar: (iso: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  permitirVacio?: boolean;
  tamano?: 'sm';
  className?: string;
}

/** Fecha (Ace "Date Picker"): campo + ícono de calendario. */
export function CampoFecha({ tamano, className = '', ...props }: PropsCampoFecha) {
  const ancla = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  return (
    <div ref={ancla} className={`input-group campo-fecha${tamano === 'sm' ? ' input-group-sm' : ''} ${className}`}>
      <EntradaFecha {...props} ancla={ancla} abierto={abierto} setAbierto={setAbierto} />
      <span className={`input-group-addon${props.disabled ? ' deshabilitado' : ''}`} role="button" aria-label="Abrir calendario"
        onMouseDown={(e) => e.preventDefault()} onClick={() => !props.disabled && setAbierto(!abierto)}>
        <i className="ace-icon fa fa-calendar bigger-110" aria-hidden="true" />
      </span>
    </div>
  );
}

interface PropsRango {
  desde: string;
  hasta: string;
  onCambiar: (rango: { desde: string; hasta: string }) => void;
  min?: string;
  max?: string;
  tamano?: 'sm';
  className?: string;
}

/** Rango de fechas (Ace "Range Picker"): desde ⇄ hasta, cada uno con su calendario. */
export function CampoRangoFechas({ desde, hasta, onCambiar, min, max, tamano, className = '' }: PropsRango) {
  const ancla = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState<'desde' | 'hasta' | null>(null);
  const rango = { desde, hasta };
  return (
    <div ref={ancla} className={`input-daterange input-group campo-rango${tamano === 'sm' ? ' input-group-sm' : ''} ${className}`}>
      <EntradaFecha
        valor={desde}
        ariaLabel="Desde"
        min={min}
        max={hasta || max}
        permitirVacio={false}
        rango={rango}
        ancla={ancla}
        abierto={abierto === 'desde'}
        setAbierto={(v) => setAbierto(v ? 'desde' : null)}
        onCambiar={(d) => onCambiar({ desde: d, hasta })}
      />
      <span className="input-group-addon" aria-hidden="true">
        <i className="fa fa-exchange" />
      </span>
      <EntradaFecha
        valor={hasta}
        ariaLabel="Hasta"
        min={desde || min}
        max={max}
        permitirVacio={false}
        rango={rango}
        ancla={ancla}
        abierto={abierto === 'hasta'}
        setAbierto={(v) => setAbierto(v ? 'hasta' : null)}
        onCambiar={(h) => onCambiar({ desde, hasta: h })}
      />
    </div>
  );
}

interface PropsFechaHora {
  id?: string;
  /** "2026-11-29T20:00" (hora local) o "" */
  valor: string;
  onCambiar: (valor: string) => void;
  /** Fecha mínima "2026-11-29" (los días anteriores quedan deshabilitados). */
  min?: string;
  disabled?: boolean;
  ariaLabel?: string;
  tamano?: 'sm';
  className?: string;
}

const HORAS = Array.from({ length: 24 }, (_, h) => dos(h));
const MINUTOS = Array.from({ length: 12 }, (_, m) => dos(m * 5));

/** Fecha y hora (Ace "Date/Time Picker"): calendario + hora y minutos. */
export function CampoFechaHora({ id, valor, onCambiar, min, disabled, ariaLabel, tamano, className = '' }: PropsFechaHora) {
  const ancla = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [escrito, setEscrito] = useState<string | null>(null);
  const [fecha = '', hora = '08:00'] = valor ? valor.split('T') : [];
  const [hh, mm] = hora.split(':');
  const texto = escrito ?? (fecha ? `${textoDeIso(fecha)} ${hora}` : '');
  const cerrar = () => setAbierto(false);
  const popup = usePopup(ancla, abierto, cerrar);
  const cambiarHora = (h: string, m: string) => onCambiar(`${fecha || isoDeFecha(new Date())}T${h}:${m}`);

  // "29/11/2026 20:00" (la hora es opcional al escribir: se conserva la anterior).
  const confirmar = () => {
    if (escrito === null) return;
    setEscrito(null);
    const [parteFecha = '', parteHora] = escrito.trim().split(/\s+/);
    const iso = isoDeTexto(parteFecha);
    const h = parteHora && /^(\d{1,2}):(\d{2})$/.exec(parteHora);
    if (iso === '' && !parteHora) return onCambiar('');
    if (!iso || !dentro(iso, min)) return;
    if (h && Number(h[1]) < 24 && Number(h[2]) < 60) onCambiar(`${iso}T${dos(Number(h[1]))}:${h[2]}`);
    else if (!parteHora) onCambiar(`${iso}T${hora}`);
  };

  return (
    <div ref={ancla} className={`input-group campo-fecha campo-fecha-hora${tamano === 'sm' ? ' input-group-sm' : ''} ${className}`}>
      <input
        id={id}
        type="text"
        autoComplete="off"
        className="form-control"
        placeholder="dd/mm/aaaa hh:mm"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        disabled={disabled}
        value={texto}
        onChange={(e) => setEscrito(e.target.value)}
        onClick={() => setAbierto(true)}
        onBlur={confirmar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            confirmar();
            cerrar();
          } else if (e.key === 'ArrowDown' && (e.altKey || !abierto)) {
            e.preventDefault();
            setAbierto(true);
          } else if (e.key === 'Tab') cerrar();
        }}
      />
      <span className={`input-group-addon${disabled ? ' deshabilitado' : ''}`} role="button" aria-label="Abrir calendario"
        onMouseDown={(e) => e.preventDefault()} onClick={() => !disabled && setAbierto(!abierto)}>
        <i className="ace-icon fa fa-clock-o bigger-110" aria-hidden="true" />
      </span>
      {popup(
        <Calendario
          key={fecha}
          valor={fecha}
          min={min}
          onElegir={(iso) => {
            setEscrito(null);
            onCambiar(`${iso}T${hora}`);
          }}
          pie={
            <div className="selector-hora">
              <i className="ace-icon fa fa-clock-o" aria-hidden="true" />
              <select className="form-control input-sm" aria-label="Hora" value={hh} onChange={(e) => cambiarHora(e.target.value, mm)}>
                {HORAS.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
              <span>:</span>
              <select className="form-control input-sm" aria-label="Minutos" value={mm} onChange={(e) => cambiarHora(hh, e.target.value)}>
                {(MINUTOS.includes(mm) ? MINUTOS : [...MINUTOS, mm].sort()).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <button type="button" className="btn btn-xs btn-primary" onClick={cerrar}>
                Listo
              </button>
            </div>
          }
        />,
      )}
    </div>
  );
}
