import type { Dispatch } from 'react';
import { nombreEmpaque } from '@/features/productos/empaques';
import { vendePorTira, type AccionCarrito, type LineaProducto } from './carrito';

/** "Unidad | Tira x10": cómo se vende la línea, si el producto también se vende por empaque. */
export function SelectorTira({ linea, despachar }: { linea: LineaProducto; despachar: Dispatch<AccionCarrito> }) {
  if (!vendePorTira(linea.producto)) return null;
  const opcion = (porTira: boolean, texto: string) => (
    <button
      type="button"
      className={`btn btn-minier ${linea.porTira === porTira ? 'btn-primary' : 'btn-white'}`}
      aria-pressed={linea.porTira === porTira}
      onClick={() => despachar({ tipo: 'cambiarTira', clave: linea.clave, porTira })}
    >
      {texto}
    </button>
  );
  return (
    <span className="btn-group selector-fraccion" role="group" aria-label={`Vender ${linea.producto.descripcion} por`}>
      {opcion(false, 'Unidad')}
      {opcion(true, `${nombreEmpaque(linea.producto.empaque)} x${linea.producto.unidadesPorTira}`)}
    </span>
  );
}
