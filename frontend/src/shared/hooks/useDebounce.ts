import { useEffect, useState } from 'react';

// Devuelve el valor recién cuando el usuario deja de escribir (evita una petición por tecla).
export function useDebounce<T>(valor: T, demoraMs = 350): T {
  const [retrasado, setRetrasado] = useState(valor);
  useEffect(() => {
    const id = setTimeout(() => setRetrasado(valor), demoraMs);
    return () => clearTimeout(id);
  }, [valor, demoraMs]);
  return retrasado;
}
