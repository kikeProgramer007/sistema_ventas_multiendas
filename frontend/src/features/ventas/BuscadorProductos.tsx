import { useEffect, useRef, useState } from 'react';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { notificar } from '@/shared/utils/notificar';
import { ventasApi } from './api';
import { useBuscarProductosVenta } from './hooks';
import { vendePorTira } from './carrito';
import { nombreEmpaque } from '@/features/productos/empaques';
import type { ProductoVenta } from './types';
import { esRepuestos } from '@/features/tienda/perfil';

interface Props {
  /** Agregar el producto por unidad. El segundo argumento pide el empaque. */
  onAgregar: (producto: ProductoVenta, porTira?: boolean) => void;
  /** Cambia cada vez que hay que volver a poner el foco en el buscador (ej: venta nueva). */
  enfocar: number;
}

// Buscador de la caja:
// - Cada medicamento muestra sus lotes: el que vence primero va adelante y, si está por vencer, en rojo.
// - Enter (o el lector de código de barras) agrega el lote que vence primero.
// - Clic en un lote agrega ese lote.
export function BuscadorProductos({ onAgregar, enfocar }: Props) {
  const [texto, setTexto] = useState('');
  const [indice, setIndice] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = useDebounce(texto.trim(), 200);
  const { data: resultados = [], isFetching } = useBuscarProductosVenta(q);

  useEffect(() => inputRef.current?.focus(), [enfocar]);

  // Deja el buscador limpio y con el foco, listo para el siguiente escaneo.
  const limpiar = () => {
    setTexto('');
    setAbierto(false);
    setIndice(0);
    inputRef.current?.focus();
  };

  const agregar = (p: ProductoVenta) => {
    onAgregar(p);
    limpiar();
  };

  const alPresionarEnter = async () => {
    const termino = texto.trim();
    if (!termino) return;
    // Si los resultados en pantalla son de este mismo texto, usar el resaltado.
    if (q === termino && resultados.length) return agregar(resultados[Math.min(indice, resultados.length - 1)]);
    // Lector de código de barras: es más rápido que la búsqueda con demora, se consulta al instante.
    const encontrados = await ventasApi.buscarProductos(termino);
    const exacto = encontrados.find((p) => p.coincidenciaExacta) ?? (encontrados.length === 1 ? encontrados[0] : undefined);
    if (exacto) agregar(exacto);
    else if (encontrados.length === 0) {
      notificar.error(`No se encontró "${termino}"`);
      limpiar();
    } else setAbierto(true);
  };

  const visibles = abierto && q.length > 0;

  return (
    <div className="buscador-venta">
      <span className="input-icon block">
        <input
          ref={inputRef}
          type="text"
          className="form-control input-lg"
          placeholder={esRepuestos() ? 'Escanea el código o escribe el nombre o el número de parte…' : 'Escanea el código de barras o escribe el nombre comercial o genérico…'}
          aria-label="Buscar producto"
          autoComplete="off"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
            setIndice(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIndice((i) => Math.min(i + 1, resultados.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIndice((i) => Math.max(i - 1, 0)); }
            if (e.key === 'Enter') { e.preventDefault(); void alPresionarEnter(); }
            if (e.key === 'Escape') setAbierto(false);
          }}
          onBlur={() => setTimeout(() => setAbierto(false), 150)}
          onFocus={() => setAbierto(true)}
        />
        <i className={`ace-icon fa ${isFetching ? 'fa-spinner fa-spin' : 'fa-barcode'}`} aria-hidden="true" />
      </span>

      {visibles && (
        <ul className="resultados-venta" role="listbox" aria-label="Productos encontrados">
          {resultados.length === 0 && !isFetching && <li className="sin-resultados">No se encontraron productos</li>}
          {resultados.length === 0 && isFetching && (
            <li className="sin-resultados"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Buscando…</li>
          )}
          {resultados.map((p, i) => {
            const agotado = p.existencia <= 0;
            return (
              <li
                key={p.id}
                role="option"
                aria-selected={i === indice}
                aria-disabled={agotado}
                className={`resultado-producto${i === indice ? ' resaltado' : ''}${agotado ? ' bloqueado' : ''}`}
                onMouseEnter={() => setIndice(i)}
                onMouseDown={(e) => { e.preventDefault(); agregar(p); }}
              >
                <div className="resultado-fila">
                  <span className="resultado-foto" aria-hidden="true">
                    {p.imagen ? <img src={p.imagen} alt="" /> : <i className="ace-icon fa fa-medkit" />}
                  </span>
                  <span className="resultado-info">
                    <strong className="resultado-nombre">{p.descripcion}</strong>
                    {p.presentacion && <span className="text-muted"> {p.presentacion}</span>}
                    {p.nombreGenerico && <span className="blue"> · {p.nombreGenerico}</span>}
                    <small className="resultado-meta">
                      <span className="resultado-codigo">{p.codigo}</span>
                      {p.laboratorio && <span className="resultado-lab">{p.laboratorio}</span>}
                    </small>
                  </span>
                  <span className="resultado-stock">
                    {agotado ? (
                      <span className="label label-danger">Agotado</span>
                    ) : (
                      <span className="badge badge-success">{p.existencia} en stock</span>
                    )}
                  </span>
                  <span className="resultado-precios">
                    <strong className="resultado-precio">Bs {p.precio}</strong>
                    {p.precioTira && (
                      <small className="resultado-precio-unidad">
                        {nombreEmpaque(p.empaque).toLowerCase()} Bs {p.precioTira}
                      </small>
                    )}
                  </span>
                </div>
                {vendePorTira(p) && !agotado && (
                  <div className="resultado-lotes">
                    <button type="button" className="chip-lote chip-ok chip-sugerido" title="Agregar una unidad"
                      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); onAgregar(p, false); limpiar(); }}>
                      Unidad · Bs {p.precio}
                    </button>
                    <button type="button" className="chip-lote chip-ok" title={`Agregar por ${nombreEmpaque(p.empaque).toLowerCase()}`}
                      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); onAgregar(p, true); limpiar(); }}>
                      {nombreEmpaque(p.empaque)} x{p.unidadesPorTira} · Bs {p.precioTira}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
