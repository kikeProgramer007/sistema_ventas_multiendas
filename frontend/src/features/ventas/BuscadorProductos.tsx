import { useEffect, useRef, useState } from 'react';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { notificar } from '@/shared/utils/notificar';
import { ventasApi } from './api';
import { useBuscarProductosVenta, type OrigenBusqueda } from './hooks';
import { vendePorTira } from './carrito';
import { nombreEmpaque } from '@/features/productos/empaques';
import type { ProductoVenta } from './types';
import { esRepuestos, iconoProducto } from '@/features/tienda/perfil';
import { DetalleResultado } from '@/rubros/repuestos/DetalleResultado';

interface Props {
  /** Agregar el producto por unidad. El segundo argumento pide el empaque. */
  onAgregar: (producto: ProductoVenta, porTira?: boolean) => void;
  /** Cambia cada vez que hay que volver a poner el foco en el buscador (ej: venta nueva). */
  enfocar: number;
  /** De dónde se buscan los productos: la caja o las cotizaciones (mismo resultado, otro permiso). */
  origen?: OrigenBusqueda;
  /** false = sin los botones de unidad/empaque (cotizaciones). */
  conEmpaques?: boolean;
}

// Buscador de la caja y de las cotizaciones:
// - Enter (o el lector de código de barras) agrega el producto resaltado o el de código exacto.
// - Los productos que se venden por empaque muestran un botón para la unidad y otro para el empaque.
// - En Repuestos cada fila muestra parte, OEM, estante y vehículos compatibles, y debajo de la pieza
//   encontrada aparecen sus equivalentes (con su stock), para venderlas sin salir de la pantalla.
export function BuscadorProductos({ onAgregar, enfocar, origen = 'ventas', conEmpaques = true }: Props) {
  const [texto, setTexto] = useState('');
  // null = el resaltado por defecto (ver `preferido`); un número = el que eligió el vendedor.
  const [elegido, setIndice] = useState<number | null>(null);
  const [abierto, setAbierto] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = useDebounce(texto.trim(), 200);
  const { data: resultados = [], isFetching } = useBuscarProductosVenta(q, origen);
  // Si lo encontrado está agotado y tiene un equivalente con stock (Repuestos), se resalta ese:
  // Enter agrega la pieza que sí se puede vender.
  const conStock = resultados[0]?.existencia <= 0 ? resultados.findIndex((p) => p.equivalenteDe && p.existencia > 0) : -1;
  const indice = elegido ?? Math.max(conStock, 0);

  useEffect(() => inputRef.current?.focus(), [enfocar]);


  // Deja el buscador limpio y con el foco, listo para el siguiente escaneo.
  const limpiar = () => {
    setTexto('');
    setAbierto(false);
    setIndice(null);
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
    const encontrados = await ventasApi.buscarProductos(termino, undefined, origen);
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
            setIndice(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIndice(Math.min(indice + 1, resultados.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIndice(Math.max(indice - 1, 0)); }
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
                className={`resultado-producto${i === indice ? ' resaltado' : ''}${agotado ? ' bloqueado' : ''}${p.equivalenteDe ? ' resultado-equivalente' : ''}`}
                onMouseEnter={() => setIndice(i)}
                onMouseDown={(e) => { e.preventDefault(); agregar(p); }}
              >
                <div className="resultado-fila">
                  <span className="resultado-foto" aria-hidden="true">
                    {p.imagen ? <img src={p.imagen} alt="" /> : <i className={`ace-icon fa fa-${iconoProducto()}`} />}
                  </span>
                  <span className="resultado-info">
                    <strong className="resultado-nombre">{p.descripcion}</strong>
                    {p.presentacion && <span className="text-muted"> {p.presentacion}</span>}
                    {p.repuesto ? (
                      <>
                        <small className="resultado-meta"><span className="resultado-codigo">{p.codigo}</span></small>
                        <DetalleResultado r={p.repuesto} equivalenteDe={p.equivalenteDe} />
                      </>
                    ) : (
                      <>
                        {p.nombreGenerico && <span className="blue"> · {p.nombreGenerico}</span>}
                        <small className="resultado-meta">
                          <span className="resultado-codigo">{p.codigo}</span>
                          {p.laboratorio && <span className="resultado-lab">{p.laboratorio}</span>}
                        </small>
                      </>
                    )}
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
                {conEmpaques && vendePorTira(p) && !agotado && (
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
