// Indicadores de carga (estilos en tema-compacto.css, sección "Indicadores de carga").

/** Mientras se descarga una sección (Suspense). */
export function CargandoPagina({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="cargando-pagina" role="status" aria-live="polite">
      <i className="fa fa-spinner fa-spin" aria-hidden="true" />
      <span>{texto}</span>
    </div>
  );
}

/** Pantalla completa (al validar la sesión). */
export function CargandoPantalla() {
  return (
    <div className="pantalla-carga" role="status" aria-label="Cargando">
      <i className="fa fa-spinner fa-spin fa-2x" aria-hidden="true" />
    </div>
  );
}

/** Capa sobre un panel mientras se actualizan sus datos. */
export function CargandoWidget() {
  return (
    <div className="capa-cargando" role="status" aria-label="Actualizando">
      <i className="fa fa-spinner fa-spin" aria-hidden="true" />
    </div>
  );
}

// Anchos variados para que el esqueleto parezca texto real.
const ANCHOS = [70, 45, 85, 55, 35, 65, 50, 80, 40, 60];

/** Filas "esqueleto" para tablas mientras llega la primera respuesta. */
export function FilasEsqueleto({ columnas, filas = 5, clasesColumna }: { columnas: number; filas?: number; clasesColumna?: (i: number) => string | undefined }) {
  return (
    <>
      {Array.from({ length: filas }, (_, f) => (
        <tr key={f} className="fila-esqueleto" aria-hidden="true">
          {Array.from({ length: columnas }, (_, c) => (
            <td key={c} className={clasesColumna?.(c)}>
              <span className="esqueleto" style={{ width: `${ANCHOS[(f * 3 + c) % ANCHOS.length]}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Bloque esqueleto para paneles que no son tablas (listas, resúmenes). */
export function LineasEsqueleto({ lineas = 4 }: { lineas?: number }) {
  return (
    <div className="lineas-esqueleto" role="status" aria-label="Cargando">
      {Array.from({ length: lineas }, (_, i) => (
        <span key={i} className="esqueleto" style={{ width: `${ANCHOS[i % ANCHOS.length]}%` }} />
      ))}
    </div>
  );
}
