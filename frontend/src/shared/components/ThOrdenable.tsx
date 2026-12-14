import type { ReactNode } from 'react';
import type { Orden } from '@/shared/api/types';

interface Props {
  /** Clave de la columna (la que se manda al backend o se usa para ordenar en el navegador). */
  campo: string;
  orden: Orden | null | undefined;
  onOrdenar: (campo: string) => void;
  className?: string;
  children: ReactNode;
}

/**
 * Encabezado de columna ordenable con las flechas de DataTables de Ace (clases sorting / sorting_asc / sorting_desc;
 * la tabla debe tener la clase "dataTable"). Clic o Enter: ascendente, otro clic: descendente.
 */
export function ThOrdenable({ campo, orden, onOrdenar, className, children }: Props) {
  const activo = orden?.campo === campo ? orden.dir : null;
  const clase = activo === 'asc' ? 'sorting_asc' : activo === 'desc' ? 'sorting_desc' : 'sorting';
  return (
    <th
      className={[className, clase].filter(Boolean).join(' ')}
      aria-sort={activo === 'asc' ? 'ascending' : activo === 'desc' ? 'descending' : 'none'}
      tabIndex={0}
      title={activo === 'asc' ? 'Orden ascendente (clic para descendente)' : 'Clic para ordenar'}
      onClick={() => onOrdenar(campo)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOrdenar(campo);
        }
      }}
    >
      {children}
    </th>
  );
}
