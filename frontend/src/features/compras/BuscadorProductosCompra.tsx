import { useRef, useState } from 'react';
import { iconoProducto } from '@/features/tienda/perfil';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { notificar } from '@/shared/utils/notificar';
import { formatearFecha } from '@/features/ventas/fechas';
import { comprasApi } from './api';
import { useBuscarProductosCompra } from './hooks';
import type { ProductoCompra } from './types';

interface Props {
  onAgregar: (p: ProductoCompra) => void;
  /** Proveedor elegido: sus productos van primero y, sin texto, se sugieren. */
  proveedorId: number | null;
}

// Buscador del formulario de compra: por nombre o con el lector de código de barras (Enter).
export function BuscadorProductosCompra({ onAgregar, proveedorId }: Props) {
  const [texto, setTexto] = useState('');
  const [indice, setIndice] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = useDebounce(texto.trim(), 200);
  const { data: resultados = [], isFetching } = useBuscarProductosCompra(q, proveedorId);
  const sugerencias = q.length === 0;

  const elegir = (p: ProductoCompra) => {
    onAgregar(p);
    setTexto('');
    setAbierto(false);
    setIndice(0);
    inputRef.current?.focus();
  };

  const alPresionarEnter = async () => {
    const termino = texto.trim();
    if (!termino) {
      if (resultados.length) elegir(resultados[Math.min(indice, resultados.length - 1)]);
      return;
    }
    if (q === termino && resultados.length) return elegir(resultados[Math.min(indice, resultados.length - 1)]);
    const encontrados = await comprasApi.buscarProductos(termino, proveedorId);
    const exacto = encontrados.find((p) => p.exacto) ?? (encontrados.length === 1 ? encontrados[0] : undefined);
    if (exacto) elegir(exacto);
    else if (encontrados.length === 0) notificar.error(`No se encontró "${termino}". Regístralo primero en Productos.`);
    else setAbierto(true);
  };

  const visibles = abierto && (q.length > 0 || (proveedorId !== null && resultados.length > 0));

  return (
    <div className="buscador-venta">
      <span className="input-icon block">
        <input
          ref={inputRef}
          type="text"
          className="form-control input-lg"
          placeholder={proveedorId ? 'Escanea o escribe el producto (o elige de los que sueles comprarle)…' : 'Escanea o escribe el producto que llegó…'}
          aria-label="Buscar producto"
          autoComplete="off"
          value={texto}
          onChange={(e) => { setTexto(e.target.value); setAbierto(true); setIndice(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setIndice((i) => Math.min(i + 1, resultados.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIndice((i) => Math.max(i - 1, 0)); }
            if (e.key === 'Enter') { e.preventDefault(); void alPresionarEnter(); }
            if (e.key === 'Escape') setAbierto(false);
          }}
          onBlur={() => setTimeout(() => setAbierto(false), 150)}
          onFocus={() => setAbierto(true)}
          onClick={() => setAbierto(true)}
        />
        <i className={`ace-icon fa ${isFetching ? 'fa-spinner fa-spin' : 'fa-barcode'}`} aria-hidden="true" />
      </span>
      {visibles && (
        <ul className="resultados-venta" role="listbox" aria-label="Productos encontrados">
          {sugerencias && <li className="resultados-titulo">Productos que sueles comprar a este proveedor</li>}
          {resultados.length === 0 && !isFetching && <li className="sin-resultados">No se encontraron productos</li>}
          {resultados.map((p, i) => {
            const agotado = p.existencia <= 0;
            const bajo = !agotado && p.existencia <= p.stockMinimo;
            return (
              <li key={p.id} role="option" aria-selected={i === indice} className={`resultado-producto${i === indice ? ' resaltado' : ''}`}
                onMouseEnter={() => setIndice(i)} onMouseDown={(e) => { e.preventDefault(); elegir(p); }}>
                <div className="resultado-fila">
                  <span className="resultado-foto" aria-hidden="true">
                    {p.imagen ? <img src={p.imagen} alt="" /> : <i className={`ace-icon fa fa-${iconoProducto()}`} />}
                  </span>
                  <span className="resultado-info">
                    <strong className="resultado-nombre">{p.descripcion}</strong>
                    {p.presentacion && <span className="text-muted"> {p.presentacion}</span>}
                    {p.nombreGenerico && <span className="blue"> · {p.nombreGenerico}</span>}
                    <small className="resultado-meta">
                      <span className="resultado-codigo">{p.codigo}</span>
                      {p.laboratorio && <span className="resultado-lab">{p.laboratorio}</span>}
                      {p.delProveedor && (
                        <span className="text-success"> · comprado el {formatearFecha(p.delProveedor.fecha)} a Bs {p.delProveedor.costo} c/u</span>
                      )}
                    </small>
                  </span>
                  <span className="resultado-stock">
                    <span className={`badge ${agotado ? 'badge-danger' : bajo ? 'badge-warning' : 'badge-success'}`}>
                      {agotado ? 'Agotado' : `${p.existencia} en stock`}
                    </span>
                  </span>
                  <span className="resultado-precios">
                    <strong className="resultado-precio">Bs {p.delProveedor?.costo ?? p.precioCompra}</strong>
                    <small className="resultado-precio-unidad">costo · vende {p.precio}</small>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
