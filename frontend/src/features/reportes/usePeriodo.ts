import { useState } from 'react';
import { fechasDe, type Periodo } from './periodos';


/** Período del reporte: botones rápidos + rango personalizado. Devuelve las fechas elegidas. */
export function usePeriodo(inicial: Periodo = '30dias') {
  const [periodo, setPeriodo] = useState<Periodo>(inicial);
  const [rango, setRango] = useState(() => fechasDe(inicial === 'rango' ? '30dias' : inicial));
  const fechas = periodo === 'rango' ? rango : fechasDe(periodo);
  return { periodo, setPeriodo, rango, setRango, ...fechas };
}

