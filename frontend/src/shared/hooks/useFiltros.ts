import { useState } from 'react';

/**
 * Filtros con botón "Consultar": lo que el usuario va eligiendo (borrador) recién se aplica
 * a la tabla al consultar. Así no se recarga la tabla con cada select que toca.
 */
export function useFiltros<T extends object>(inicial: T, alAplicar?: () => void) {
  const [borrador, setBorrador] = useState<T>(inicial);
  const [aplicados, setAplicados] = useState<T>(inicial);
  return {
    borrador,
    aplicados,
    cambiar: <K extends keyof T>(campo: K, valor: T[K]) => setBorrador((b) => ({ ...b, [campo]: valor })),
    aplicar: () => {
      setAplicados(borrador);
      alAplicar?.();
    },
    /** Aplica directo (ej: al llegar desde un indicador con ?alerta=). */
    fijar: (valores: T) => {
      setBorrador(valores);
      setAplicados(valores);
      alAplicar?.();
    },
    hayCambios: JSON.stringify(borrador) !== JSON.stringify(aplicados),
  };
}
