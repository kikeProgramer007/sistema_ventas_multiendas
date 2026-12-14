import { dos, isoDeFecha, textoDeIso } from './fechaLocal';

export interface Periodo {
  desde: string; // "aaaa-mm-dd" o "" (sin límite)
  hasta: string;
}

const hoy = () => new Date();
const dia = (f: Date, sumar = 0) => isoDeFecha(new Date(f.getFullYear(), f.getMonth(), f.getDate() + sumar));

/** Atajos del período. */
export const PERIODOS = {
  hoy: () => ({ desde: dia(hoy()), hasta: dia(hoy()) }),
  ayer: () => ({ desde: dia(hoy(), -1), hasta: dia(hoy(), -1) }),
  semana: () => {
    const f = hoy();
    const lunes = (f.getDay() + 6) % 7;
    return { desde: dia(f, -lunes), hasta: dia(f) };
  },
  mes: () => {
    const f = hoy();
    return { desde: `${f.getFullYear()}-${dos(f.getMonth() + 1)}-01`, hasta: dia(f) };
  },
  mesPasado: () => {
    const f = hoy();
    return { desde: isoDeFecha(new Date(f.getFullYear(), f.getMonth() - 1, 1)), hasta: isoDeFecha(new Date(f.getFullYear(), f.getMonth(), 0)) };
  },
  todo: () => ({ desde: '', hasta: '' }),
} satisfies Record<string, () => Periodo>;

export const NOMBRES_PERIODO: Record<keyof typeof PERIODOS, string> = {
  hoy: 'Hoy',
  ayer: 'Ayer',
  semana: 'Esta semana',
  mes: 'Este mes',
  mesPasado: 'Mes pasado',
  todo: 'Todas las fechas',
};

/** Texto del período: "Hoy", "Este mes", "01/11/2026 – 15/11/2026" o el placeholder. */
export function textoPeriodo(p: Periodo, vacio = 'Todas las fechas') {
  if (!p.desde && !p.hasta) return vacio;
  const atajo = (Object.keys(PERIODOS) as (keyof typeof PERIODOS)[]).find((k) => {
    const v = PERIODOS[k]();
    return k !== 'todo' && v.desde === p.desde && v.hasta === p.hasta;
  });
  if (atajo) return NOMBRES_PERIODO[atajo];
  if (p.desde === p.hasta) return textoDeIso(p.desde);
  return `${p.desde ? textoDeIso(p.desde) : '…'} – ${p.hasta ? textoDeIso(p.hasta) : '…'}`;
}
