import {perfil} from '@/features/tienda/perfil';
import { TablaPaginada, type Columna } from '@/shared/components/TablaPaginada';
import type { Orden } from '@/shared/api/types';
import { BotonesFila, BotonIcono } from '@/shared/components/BotonesFila';
import { notificar } from '@/shared/utils/notificar';
import { useDesactivarProducto, useProductos } from './hooks';
import type { ParametrosProductos, Producto } from './types';
import { nombreEmpaque } from './empaques';
import { Tooltip } from '@/shared/components/Tooltip';
import { Vencimiento } from '../inventario/Vencimiento';
import type { PestanaFicha } from './ProductoFichaModal';

interface Props {
  parametros: ParametrosProductos;
  busqueda: string;
  onBuscar: (texto: string) => void;
  onCambiarPagina: (pagina: number) => void;
  onCambiarPorPagina: (cantidad: number) => void;
  onEditar?: (producto: Producto) => void;
  onAjustar: (producto: Producto) => void;
  /** Abre la ficha del producto (datos y lotes). */
  onVer: (producto: Producto, pestana?: PestanaFicha) => void;
  /** El buscador está en la barra de filtros. */
  ocultarBuscador?: boolean;
  /** Orden por columna (clic en el encabezado). */
  orden?: Orden | null;
  onOrdenar?: (campo: string) => void;
}

export function ProductosTabla({ parametros, busqueda, onBuscar, onCambiarPagina, onCambiarPorPagina, onEditar, onAjustar, onVer, ocultarBuscador, orden, onOrdenar }: Props) {
  const consulta = useProductos(parametros);
  const desactivar = useDesactivarProducto();

  const eliminar = async (p: Producto) => {
    const ok = await notificar.confirmar('¿Eliminar producto?', `"${p.descripcion}" dejará de aparecer en el catálogo.`, 'Sí, eliminar');
    if (!ok) return;
    try {
      await desactivar.mutateAsync(p.id);
      notificar.exito('Producto eliminado');
    } catch (error) {
      notificar.error(error);
    }
  };

  const repuestos = perfil.rubro === 'REPUESTOS';
  const columnasRepuesto: Columna<Producto>[] = [
    { titulo: 'Marca', celda: p => p.repuesto?.marca || '—' },
    { titulo: 'OEM / referencias', ocultarEnMovil: true, celda: p => {
      const codigos = [p.repuesto?.oem, ...(p.repuesto?.referencias || '').split(',')].map(c => c?.trim()).filter(Boolean);
      return [...new Set(codigos)].join(' · ') || '—';
    } },
    ...(perfil.vehiculos ? [{ titulo: 'Aplicación', ocultarEnMovil: true, celda: (p: Producto) => {
      const versiones = (p.repuesto?.aplicaciones || '').split(',').map(v => v.trim()).filter(Boolean);
      return versiones.length ? <button className="btn-enlace" title={versiones.join(' · ')} onClick={() => onVer(p)}>
        {versiones[0]}{versiones.length > 1 && ' (+' + (versiones.length - 1) + ')'}
      </button> : '—';
    } }] : []),
    { titulo: 'Ubicación', ocultarEnMovil: true, celda: p => p.repuesto?.ubicacion || '—' },
  ];
  const columnas: Columna<Producto>[] = [
    { titulo: repuestos ? 'Código de tienda' : 'Código', orden: 'codigo', ocultarEnMovil: true, celda: (p) => <span className="codigo-barras">{p.codigo}</span> },
    {
      titulo: 'Producto',
      orden: 'descripcion',
      celda: (p) => (
        <div className="producto-con-foto">
          {p.imagen && <img className="miniatura-producto" src={p.imagen} alt="" loading="lazy" />}
          <div>
            <button type="button" className="btn-enlace producto-nombre-enlace" onClick={() => onVer(p)} title="Ver ficha del producto">
              <strong className="producto-nombre">{p.descripcion}</strong>
            </button>
            <small className="producto-sub">
              {p.nombreGenerico && <span className="blue">{p.nombreGenerico} · </span>}
              {repuestos ? p.repuesto?.parte : p.laboratorio?.nombre}
            </small>
          </div>
        </div>
      ),
    },
    ...(repuestos ? columnasRepuesto : [
    { titulo: 'Tipo', orden: 'tipo', ocultarEnMovil: true, celda: (p: Producto) => p.tipo.nombre },
    { titulo: 'Presentación', orden: 'presentacion', ocultarEnMovil: true, celda: (p: Producto) => <span title={p.presentacion.nombre}>{p.presentacion.nombreCorto}</span> },
    ]),
    {
      titulo: 'Precio',
      orden: 'precio',
      className: 'text-right',
      celda: (p) => (
        <div className="celda-precio">
          <span>
            {p.precio}
            {p.precioTira && <small className="precio-unidad"> c/u</small>}
          </span>
          {p.precioTira && (
            <small className="producto-sub" title={`Precio de ${nombreEmpaque(p.empaque).toLowerCase()} de ${p.unidadesPorTira} unidades`}>
              {nombreEmpaque(p.empaque)} de {p.unidadesPorTira}: {p.precioTira}
            </small>
          )}
        </div>
      ),
    },
    {
      titulo: 'Vence',
      orden: 'vence',
      celda: (p) =>
        p.vence ? (
          <button type="button" className="btn-enlace celda-vence" onClick={() => onVer(p, 'lotes')}
            title={p.lotesConStock > 1 ? `El lote que vence primero. Tiene ${p.lotesConStock} lotes: clic para verlos` : 'Ver el lote'}>
            <Vencimiento fecha={p.vence.fecha} estado={p.vence.estado} />
          </button>
        ) : (
          <span className="text-muted" title="No controla vencimiento">—</span>
        ),
    },
    {
      titulo: 'Stock',
      orden: 'stock',
      className: 'text-center',
      celda: (p) => (
        <Tooltip texto="Contar stock: corrige con lo que hay en el estante (la mercadería nueva entra con Nueva compra)">
          <button type="button" className="btn-enlace" onClick={() => onAjustar(p)}>
            <Stock cantidad={p.existencia} minimo={p.stockMinimo} />
          </button>
        </Tooltip>
      ),
    },
    {
      titulo: 'Acciones',
      className: 'col-acciones',
      celda: (p: Producto) => (
        <BotonesFila
          nombre={p.descripcion}
          onVer={() => onVer(p)}
          onEditar={onEditar ? () => onEditar(p) : undefined}
          onEliminar={onEditar ? () => eliminar(p) : undefined}
          deshabilitado={desactivar.isPending}
        >
          <BotonIcono icono="sliders" titulo="Contar stock" etiqueta={`Contar stock de ${p.descripcion}`} color="orange" onClick={() => onAjustar(p)} />
        </BotonesFila>
      ),
    },
  ];

  return (
    <TablaPaginada
      columnas={!repuestos && perfil.vencimientos?columnas:columnas.filter(c=>c.orden!=='vence')}
      resultado={consulta.data}
      cargando={consulta.isFetching}
      error={consulta.isError ? consulta.error : null}
      claveFila={(p) => p.id}
      busqueda={busqueda}
      onBuscar={onBuscar}
      ocultarBuscador={ocultarBuscador}
      porPagina={parametros.porPagina}
      onCambiarPorPagina={onCambiarPorPagina}
      onCambiarPagina={onCambiarPagina}
      orden={orden}
      onOrdenar={onOrdenar}
    />
  );
}

function Stock({ cantidad, minimo }: { cantidad: number; minimo: number }) {
  if (cantidad === 0) return <span className="badge badge-danger" title="Agotado">0</span>;
  if (cantidad <= minimo) return <span className="badge badge-warning" title={`Stock bajo (mínimo ${minimo})`}>{cantidad}</span>;
  return <span className="badge badge-success">{cantidad}</span>;
}
