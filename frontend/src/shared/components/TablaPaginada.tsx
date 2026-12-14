import { AlertaError } from './AlertaError';
import type { ReactNode } from 'react';
import type { Orden, Paginado } from '@/shared/api/types';
import type { ValorOrden } from '@/shared/utils/ordenar';
import { ThOrdenable } from './ThOrdenable';
import { useRetraso } from '@/shared/utils/useRetraso';
import { CargandoWidget, FilasEsqueleto } from './Cargando';
import { Paginacion } from './Paginacion';

// Tabla reutilizable con buscador, "Mostrar N registros", paginación del servidor y orden por columna.
// Cada módulo solo define sus columnas (las que tienen `orden` se ordenan con un clic en el encabezado).

export interface Columna<T> {
  titulo: string;
  celda: (fila: T) => ReactNode;
  className?: string;
  /** Se oculta en pantallas de celular (< 768 px) para que la tabla entre sin desplazarse. */
  ocultarEnMovil?: boolean;
  /** Clave para ordenar por esta columna (la que acepta el backend en ?orden=). Sin ella, la columna no se ordena. */
  orden?: string;
  /** Solo para tablas ordenadas en el navegador (paginarLocal): valor de la fila para esta columna. */
  valorOrden?: (fila: T) => ValorOrden;
}

/** Para paginarLocal: valor de una fila según la columna `campo` (usa Columna.valorOrden). */
export function valorDeColumna<T>(columnas: Columna<T>[]) {
  return (fila: T, campo: string): ValorOrden => columnas.find((c) => c.orden === campo)?.valorOrden?.(fila);
}

const clasesColumna = <T,>(c: Columna<T>) => [c.className, c.ocultarEnMovil && 'hidden-xs'].filter(Boolean).join(' ') || undefined;

interface Props<T> {
  columnas: Columna<T>[];
  resultado: Paginado<T> | undefined;
  cargando: boolean;
  /** Error de la consulta: se muestra con su detalle plegado. */
  error?: unknown;
  claveFila: (fila: T) => string | number;
  busqueda: string;
  onBuscar: (texto: string) => void;
  porPagina: number;
  onCambiarPorPagina: (cantidad: number) => void;
  onCambiarPagina: (pagina: number) => void;
  filtros?: ReactNode;
  /** El buscador está en la barra de filtros (BarraFiltros): aquí no se repite. */
  ocultarBuscador?: boolean;
  /** Orden actual y qué hacer al hacer clic en un encabezado ordenable (ver useListado). */
  orden?: Orden | null;
  onOrdenar?: (campo: string) => void;
}

const OPCIONES_POR_PAGINA = [5, 10, 25, 50, 100];

export function TablaPaginada<T>(props: Props<T>) {
  const { columnas, resultado, cargando, error, claveFila } = props;
  const filas = resultado?.datos ?? [];
  const desde = resultado && resultado.total > 0 ? (resultado.pagina - 1) * resultado.porPagina + 1 : 0;
  const hasta = resultado ? desde + filas.length - (filas.length ? 1 : 0) : 0;
  // Al cambiar de página o filtrar: capa sobre la tabla (solo si demora, para que no parpadee).
  const actualizando = useRetraso(cargando && !!resultado);

  return (
    <div className="dataTables_wrapper">
      <div className="tabla-toolbar">
        <label className="tabla-mostrar">
          Mostrar
          <select
            className="form-control input-sm"
            value={props.porPagina}
            onChange={(e) => props.onCambiarPorPagina(Number(e.target.value))}
          >
            {OPCIONES_POR_PAGINA.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        {props.filtros}
        {!props.ocultarBuscador && (
        <span className="input-icon tabla-buscar">
          <input
            type="search"
            className="form-control input-sm"
            placeholder="Buscar…"
            aria-label="Buscar"
            value={props.busqueda}
            onChange={(e) => props.onBuscar(e.target.value)}
          />
          <i className="ace-icon fa fa-search" aria-hidden="true" />
        </span>
        )}
      </div>

      <div className="table-responsive position-relative" aria-busy={cargando}>
        <table className="table table-striped table-bordered table-condensed dataTable">
          <thead>
            <tr>
              {columnas.map((c) =>
                c.orden && props.onOrdenar ? (
                  <ThOrdenable key={c.titulo} campo={c.orden} orden={props.orden} onOrdenar={props.onOrdenar} className={clasesColumna(c)}>
                    {c.titulo}
                  </ThOrdenable>
                ) : (
                  <th key={c.titulo} className={clasesColumna(c)}>{c.titulo}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {error != null ? (
              <FilaMensaje columnas={columnas.length}><AlertaError error={error} compacta /></FilaMensaje>
            ) : cargando && !resultado ? (
              <FilasEsqueleto columnas={columnas.length} filas={Math.min(props.porPagina, 8)} clasesColumna={(i) => clasesColumna(columnas[i]!)} />
            ) : filas.length === 0 ? (
              <FilaMensaje columnas={columnas.length}>No se encontraron registros</FilaMensaje>
            ) : (
              filas.map((fila) => (
                <tr key={claveFila(fila)}>
                  {columnas.map((c) => (
                    <td key={c.titulo} className={clasesColumna(c)}>{c.celda(fila)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
        {actualizando && <CargandoWidget />}
      </div>

      <div className="tabla-footer">
        <div className="dataTables_info" role="status">
          {resultado?.total ? `${desde}–${hasta} de ${resultado.total}` : cargando ? 'Cargando…' : 'Sin registros'}
          {cargando && resultado && <i className="fa fa-spinner fa-spin margin-left-5" aria-hidden="true" />}
        </div>
        <Paginacion pagina={resultado?.pagina ?? 1} paginas={resultado?.paginas ?? 1} onCambiar={props.onCambiarPagina} />
      </div>
    </div>
  );
}

function FilaMensaje({ columnas, className = '', children }: { columnas: number; className?: string; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={columnas} className={`dataTables_empty ${className}`}>{children}</td>
    </tr>
  );
}
