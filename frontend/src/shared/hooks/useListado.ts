import { useState } from 'react';
import type { Orden, ParametrosListado } from '@/shared/api/types';
import { useDebounce } from './useDebounce';

// Estado común de cualquier tabla: texto de búsqueda, página, cantidad por página y orden por columna.
// La búsqueda y el orden se aplican desde la página 1.
// `ordenInicial` muestra la flecha del orden con que llegan los datos (ej: N° descendente).
export function useListado(porPaginaInicial = 10, ordenInicial: Orden | null = null) {
  const [busqueda, setBusquedaTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPaginaValor] = useState(porPaginaInicial);
  const [orden, setOrden] = useState<Orden | null>(ordenInicial);
  const q = useDebounce(busqueda.trim());

  const parametros: ParametrosListado = { q, pagina, porPagina, ...(orden ? { orden: orden.campo, dir: orden.dir } : {}) };

  return {
    parametros,
    busqueda,
    orden,
    setBusqueda: (texto: string) => {
      setBusquedaTexto(texto);
      setPagina(1);
    },
    setPagina,
    setPorPagina: (cantidad: number) => {
      setPorPaginaValor(cantidad);
      setPagina(1);
    },
    /** Clic en un encabezado: primero ascendente; otro clic en el mismo, descendente (y así). */
    ordenar: (campo: string) => {
      setOrden((actual) => (actual?.campo === campo ? { campo, dir: actual.dir === 'asc' ? 'desc' : 'asc' } : { campo, dir: 'asc' }));
      setPagina(1);
    },
    /** Para filtros propios de cada pantalla: vuelve a la página 1. */
    reiniciarPagina: () => setPagina(1),
  };
}
