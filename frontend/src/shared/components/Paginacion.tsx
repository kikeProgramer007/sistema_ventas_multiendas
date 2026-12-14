// Paginación con el mismo aspecto que DataTables: "Anterior 1 2 3 Siguiente".
interface Props {
  pagina: number;
  paginas: number;
  onCambiar: (pagina: number) => void;
}

export function Paginacion({ pagina, paginas, onCambiar }: Props) {
  const numeros = rangoVisible(pagina, paginas);
  return (
    <nav aria-label="Paginación">
      <ul className="pagination pagination-sm">
        <li className={pagina <= 1 ? 'disabled' : ''}>
          <a href="#" onClick={(e) => { e.preventDefault(); if (pagina > 1) onCambiar(pagina - 1); }}>
            <i className="ace-icon fa fa-angle-left" aria-hidden="true" />
            <span className="sr-only">Anterior</span>
          </a>
        </li>
        {numeros.map((n, i) =>
          n === null ? (
            <li key={`sep-${i}`} className="disabled"><span>…</span></li>
          ) : (
            <li key={n} className={n === pagina ? 'active' : ''}>
              <a
                href="#"
                aria-current={n === pagina ? 'page' : undefined}
                onClick={(e) => { e.preventDefault(); onCambiar(n); }}
              >
                {n}
              </a>
            </li>
          ),
        )}
        <li className={pagina >= paginas ? 'disabled' : ''}>
          <a href="#" onClick={(e) => { e.preventDefault(); if (pagina < paginas) onCambiar(pagina + 1); }}>
            <i className="ace-icon fa fa-angle-right" aria-hidden="true" />
            <span className="sr-only">Siguiente</span>
          </a>
        </li>
      </ul>
    </nav>
  );
}

// Muestra como máximo 7 botones: 1 … 4 5 6 … 20
function rangoVisible(actual: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const inicio = Math.max(2, Math.min(actual - 1, total - 4));
  const fin = Math.min(total - 1, Math.max(actual + 1, 5));
  const medio = Array.from({ length: fin - inicio + 1 }, (_, i) => inicio + i);
  return [1, ...(inicio > 2 ? [null] : []), ...medio, ...(fin < total - 1 ? [null] : []), total];
}
