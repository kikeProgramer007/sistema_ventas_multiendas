import { useEffect, useState, type CSSProperties } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { Paginacion } from '@/shared/components/Paginacion';
import { ControlCantidad } from '@/shared/components/ControlCantidad';
import { Tooltip } from '@/shared/components/Tooltip';
import { FichaCatalogoModal } from './FichaCatalogoModal';
import './cotizaciones.css';
import { ChipsCodigos, type CodigoTarjeta } from './ChipsCodigos';
import { Interruptor } from '@/shared/components/Interruptor';
import { iconoProducto } from '@/features/tienda/perfil';
import { aMonto } from '../ventas/dinero';

/** Producto tal como lo devuelve /cotizaciones/catalogo (o /ventas/catalogo). */
export interface ProductoCatalogo {
  id: number;
  codigo: string;
  descripcion: string;
  /** Parte · OEM · ubicación (Repuestos) o nombre genérico (Farmacia). */
  detalle: string;
  /** Marca (Repuestos) o laboratorio (Farmacia). */
  fabricante: string;
  categoria: string;
  presentacion: string;
  precioCentavos: number;
  existencia: number;
  /** Por debajo o igual a este stock la tarjeta avisa en amarillo. */
  stockMinimo: number;
  imagen: string | null;
  /** Códigos del rubro (PROD, OEM, REF) para las etiquetas de la tarjeta. Vacío en Farmacia. */
  codigos?: CodigoTarjeta[];
}
interface PaginaCatalogo {
  datos: ProductoCatalogo[];
  total: number;
  pagina: number;
  porPagina: number;
  paginas: number;
}
interface FiltroRubro {
  clave: string;
  titulo: string;
  icono: string;
  opciones: { valor: string; texto: string; padre?: string }[];
  depende?: string;
}
interface FiltrosCatalogo {
  categorias: { id: number; nombre: string }[];
  filtros: FiltroRubro[];
}

/** Verde con stock suficiente, amarillo en el mínimo o por debajo, rojo agotado (igual que el listado de productos). */
export type EstadoStock = 'ok' | 'bajo' | 'agotado';
export const estadoStock = (p: { existencia: number; stockMinimo: number }): EstadoStock =>
  p.existencia <= 0 ? 'agotado' : p.existencia <= p.stockMinimo ? 'bajo' : 'ok';
export const ESTADO_STOCK: Record<EstadoStock, { clase: string }> = {
  ok: { clase: 'label-success' },
  bajo: { clase: 'label-warning' },
  agotado: { clase: 'label-danger' },
};

const ORDENES = [
  { valor: 'nombre', texto: 'Nombre (A-Z)' },
  { valor: 'stock', texto: 'Más stock primero' },
  { valor: 'precio', texto: 'Precio: menor a mayor' },
  { valor: 'precioDesc', texto: 'Precio: mayor a menor' },
];
const POR_PAGINA = [12, 24, 48, 96];

// Columnas y tamaño de imagen quedan guardados en este equipo (cada vendedor los ajusta a su pantalla).
// v2: con el cambio a 4 columnas por defecto, todos los equipos vuelven a empezar en 4 (después se recuerda lo que elijan).
const CLAVE_VISTA = 'cotizaciones.catalogo.v2';
type Vista = { columnas: number; porPagina: number };
const VISTA_INICIAL: Vista = { columnas: 4, porPagina: 24 };
const MIN_COLUMNAS = 3;
const MAX_COLUMNAS = 8;
function leerVista(): Vista {
  try {
    const v = { ...VISTA_INICIAL, ...(JSON.parse(localStorage.getItem(CLAVE_VISTA) ?? '{}') as Partial<Vista>) };
    return { columnas: Math.min(MAX_COLUMNAS, Math.max(MIN_COLUMNAS, Number(v.columnas) || VISTA_INICIAL.columnas)), porPagina: v.porPagina };
  } catch {
    return VISTA_INICIAL;
  }
}

/** Pantalla que usa el catálogo: decide la API (y su permiso) y los textos de "Agregar a…". */
export type OrigenCatalogo = 'cotizaciones' | 'ventas';
export const DESTINO: Record<OrigenCatalogo, string> = { cotizaciones: 'la cotización', ventas: 'la venta' };

interface Props {
  onAgregar: (p: ProductoCatalogo) => void;
  /** Cantidad de cada producto que ya está en la cotización o en la venta (por id). */
  enCotizacion: Map<number, number>;
  origen?: OrigenCatalogo;
}

// Catálogo con imágenes para cotizar mirando las piezas: búsqueda, categorías, filtros del rubro
// (marca, vehículo, motor, ubicación en Repuestos), solo con stock, orden y paginación.
export function CatalogoProductos({ onAgregar, enCotizacion, origen = 'cotizaciones' }: Props) {
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const [vista, cambiarVista] = useState(leerVista);
  const [texto, escribir] = useState('');
  const [categoria, elegirCategoria] = useState<number>();
  const [conStock, soloConStock] = useState(false);
  const [orden, ordenar] = useState('nombre');
  const [elegidos, elegir] = useState<Record<string, string>>({});
  const [pagina, irA] = useState(1);
  const [menu, abrirMenu] = useState<number>();
  const [ficha, verFicha] = useState<ProductoCatalogo>();
  // El menú de opciones de la tarjeta se cierra al hacer clic fuera o con Escape.
  useEffect(() => {
    if (menu === undefined) return;
    const cerrar = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest('.tarjeta-opciones')) abrirMenu(undefined);
    };
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', cerrar);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      document.removeEventListener('keydown', cerrar);
    };
  }, [menu]);
  const q = useDebounce(texto.trim(), 300);

  const ajustarVista = (cambio: Partial<Vista>) =>
    cambiarVista((v) => {
      const nueva = { ...v, ...cambio };
      localStorage.setItem(CLAVE_VISTA, JSON.stringify(nueva));
      return nueva;
    });

  const filtros = useQuery({
    queryKey: [origen, 'catalogo', 'filtros'],
    queryFn: () => http<FiltrosCatalogo>(`/${origen}/catalogo/filtros`),
    staleTime: 60_000,
  });
  const parametros = new URLSearchParams({
    q,
    orden,
    conStock: conStock ? '1' : '0',
    pagina: String(pagina),
    porPagina: String(vista.porPagina),
    ...(categoria ? { categoria: String(categoria) } : {}),
    ...Object.fromEntries(Object.entries(elegidos).filter(([, v]) => v)),
  });
  const lista = useQuery({
    queryKey: [origen, 'catalogo', parametros.toString()],
    queryFn: ({ signal }) => http<PaginaCatalogo>(`/${origen}/catalogo?` + parametros.toString(), { signal }),
    placeholderData: keepPreviousData,
  });

  /** Cualquier cambio de filtro vuelve a la página 1. */
  const filtrar = <T,>(fijar: (v: T) => void) => (v: T) => {
    fijar(v);
    irA(1);
  };
  function elegirFiltro(f: FiltroRubro, valor: string) {
    elegir((e) => {
      const nuevo = { ...e, [f.clave]: valor };
      // Al cambiar la marca del vehículo se borra el modelo que dependía de ella.
      for (const hijo of filtros.data?.filtros ?? []) if (hijo.depende === f.clave) nuevo[hijo.clave] = '';
      return nuevo;
    });
    irA(1);
  }
  const hayFiltros = !!(texto || categoria || conStock || Object.values(elegidos).some(Boolean));
  function limpiarFiltros() {
    escribir('');
    elegirCategoria(undefined);
    soloConStock(false);
    elegir({});
    irA(1);
  }

  const datos = lista.data;
  const desde = datos && datos.total ? (datos.pagina - 1) * datos.porPagina + 1 : 0;
  const hasta = datos ? desde + datos.datos.length - (datos.datos.length ? 1 : 0) : 0;

  return (
    <div className="catalogo-cot">
      <div className="catalogo-barra">
        <div className="input-group catalogo-busqueda">
          <span className="input-group-addon catalogo-lupa">
            <i className="ace-icon fa fa-search" aria-hidden="true" />
          </span>
          <input
            className="form-control"
            value={texto}
            aria-label="Buscar en el catálogo"
            placeholder="Buscar por nombre, código, número de parte, OEM o vehículo…"
            onChange={(e) => filtrar(escribir)(e.target.value)}
          />
          {texto && (
            <span className="input-group-btn">
              <button type="button" className="btn btn-white btn-default" aria-label="Borrar búsqueda" onClick={() => filtrar(escribir)('')}>
                <i className="ace-icon fa fa-times" aria-hidden="true" />
              </button>
            </span>
          )}
        </div>
        <select className="form-control catalogo-orden" aria-label="Ordenar" value={orden} onChange={(e) => filtrar(ordenar)(e.target.value)}>
          {ORDENES.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-xs btn-white btn-default" aria-expanded={mostrarFiltros} aria-controls="catalogo-filtros" onClick={() => setMostrarFiltros((visible) => !visible)}>
          {mostrarFiltros ? 'Ocultar filtros' : 'Más filtros'} <i className={`ace-icon fa fa-chevron-${mostrarFiltros ? 'up' : 'down'}`} aria-hidden="true" />
        </button>
        {hayFiltros && (
          <button type="button" className="btn btn-xs btn-white btn-warning catalogo-limpiar" onClick={limpiarFiltros}>
            <i className="ace-icon fa fa-eraser" aria-hidden="true" /> Quitar filtros
          </button>
        )}
      </div>

      {!!filtros.data?.categorias.length && (
        <div className="catalogo-categorias" role="group" aria-label="Categoría">
          {[{ id: undefined, nombre: 'Todos' }, ...filtros.data.categorias].map((c) => (
            <button
              key={c.id ?? 0}
              type="button"
              className={`btn btn-xs btn-round ${categoria === c.id ? 'btn-primary' : 'btn-white btn-default'}`}
              aria-pressed={categoria === c.id}
              onClick={() => filtrar(elegirCategoria)(c.id)}
            >
              {c.nombre}
            </button>
          ))}
        </div>
      )}

      <div id="catalogo-filtros" className="catalogo-filtros" style={mostrarFiltros ? undefined : { display: 'none' }}>
          {filtros.data?.filtros.map((f) => {
            const padre = f.depende ? elegidos[f.depende] : '';
            const opciones = f.depende && padre ? f.opciones.filter((o) => o.padre === padre) : f.opciones;
            return (
              <label key={f.clave} className="catalogo-filtro">
                <span>
                  <i className={`ace-icon fa fa-${f.icono}`} aria-hidden="true" /> {f.titulo}
                </span>
                <select
                  className={`form-control input-sm${elegidos[f.clave] ? ' catalogo-filtro-activo' : ''}`}
                  aria-label={f.titulo}
                  value={elegidos[f.clave] ?? ''}
                  disabled={!opciones.length}
                  onChange={(e) => elegirFiltro(f, e.target.value)}
                >
                  <option value="">{opciones.length ? 'Todos' : 'Sin datos'}</option>
                  {opciones.map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {o.texto}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        <Interruptor id="catalogo-con-stock" etiqueta="Solo con stock" checked={conStock} onChange={(e) => filtrar(soloConStock)(e.target.checked)} />
          <div className="catalogo-filtro catalogo-columnas">
            <label htmlFor="catalogo-columnas">
              <i className="ace-icon fa fa-th" aria-hidden="true" /> Columnas
            </label>
            <ControlCantidad
              id="catalogo-columnas"
              ancho="bloque"
              valor={vista.columnas}
              min={MIN_COLUMNAS}
              max={MAX_COLUMNAS}
              etiqueta="Columnas del catálogo"
              onCambiar={(columnas) => columnas !== '' && ajustarVista({ columnas })}
            />
          </div>
      </div>

      {lista.error && <div className="alert alert-danger alerta-compacta">No se pudo cargar el catálogo</div>}
      {datos?.datos.length === 0 ? (
        <div className="carrito-vacio">
          <i className="ace-icon fa fa-search" aria-hidden="true" />
          <p>No hay productos con estos filtros.</p>
          {hayFiltros && <small>Prueba quitando algún filtro.</small>}
        </div>
      ) : (
        <div
          className={`catalogo-grilla${lista.isFetching ? ' catalogo-cargando' : ''}`}
          style={{ '--catalogo-columnas': vista.columnas } as CSSProperties}
          aria-busy={lista.isFetching}
        >
          {datos?.datos.map((p) => {
            const agregados = enCotizacion.get(p.id) ?? 0;
            const estado = estadoStock(p);
            return (
              <article key={p.id} className={`tarjeta-catalogo tarjeta-${estado}`}>
                <div className={`dropdown tarjeta-opciones${menu === p.id ? ' open' : ''}`}>
                  <Tooltip texto="Opciones" posicion="left">
                    <button
                      type="button"
                      className="tarjeta-opciones-boton"
                      aria-label={`Opciones de ${p.descripcion}`}
                      aria-haspopup="menu"
                      aria-expanded={menu === p.id}
                      onClick={() => abrirMenu(menu === p.id ? undefined : p.id)}
                    >
                      <i className="ace-icon fa fa-ellipsis-v" aria-hidden="true" />
                    </button>
                  </Tooltip>
                  {menu === p.id && (
                    <ul className="dropdown-menu dropdown-menu-right dropdown-light dropdown-caret" role="menu">
                      <li role="none">
                        <a
                          href="#"
                          role="menuitem"
                          onClick={(e) => {
                            e.preventDefault();
                            abrirMenu(undefined);
                            verFicha(p);
                          }}
                        >
                          <i className="ace-icon fa fa-info-circle blue" aria-hidden="true" /> Ver información
                        </a>
                      </li>
                      <li role="none" className={estado === 'agotado' ? 'disabled' : undefined}>
                        <a
                          href="#"
                          role="menuitem"
                          aria-disabled={estado === 'agotado'}
                          onClick={(e) => {
                            e.preventDefault();
                            if (estado === 'agotado') return;
                            abrirMenu(undefined);
                            onAgregar(p);
                          }}
                        >
                          <i className="ace-icon fa fa-plus green" aria-hidden="true" /> Agregar a {DESTINO[origen]}
                        </a>
                      </li>
                    </ul>
                  )}
                </div>
                <span
                  className={`label label-sm tarjeta-stock ${ESTADO_STOCK[estado].clase}`}
                  title={estado === 'bajo' ? `Stock bajo: el mínimo es ${p.stockMinimo}` : undefined}
                >
                  {estado === 'agotado' ? 'AGOTADO' : `DISPONIBLE ${p.existencia}`}
                </span>
                {/* Clic (o Enter) en la foto: abre Ver información. El ⋮ y la etiqueta de stock van encima, aparte. */}
                <div
                  className="tarjeta-imagen"
                  role="button"
                  tabIndex={0}
                  title="Ver información"
                  aria-label={`Ver información de ${p.descripcion}`}
                  onClick={() => verFicha(p)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      verFicha(p);
                    }
                  }}
                >
                  {p.imagen ? (
                    <img src={p.imagen} alt={p.descripcion} loading="lazy" />
                  ) : (
                    <span className="tarjeta-sin-imagen" aria-label="Sin imagen">
                      <i className={`ace-icon fa fa-${iconoProducto()}`} aria-hidden="true" />
                      <small>Sin imagen</small>
                    </span>
                  )}
                </div>
                <div className="tarjeta-cuerpo">
                  <div className="tarjeta-titulo-precio">
                    <h5 className="tarjeta-nombre" title={p.descripcion}>{p.descripcion}</h5>
                    <strong className="tarjeta-precio">Bs {aMonto(p.precioCentavos)}</strong>
                  </div>
                  {p.codigos?.length ? (
                    <ChipsCodigos codigo={p.codigo} codigos={p.codigos} fabricante={p.fabricante} maxReferencias={1} />
                  ) : (
                    <>
                      <small className="tarjeta-codigo">
                        {p.codigo}
                        {p.fabricante && <> · {p.fabricante}</>}
                      </small>
                      {p.detalle && (
                        <small className="tarjeta-detalle" title={p.detalle}>
                          {p.detalle}
                        </small>
                      )}
                    </>
                  )}
                </div>
                <button
                  type="button"
                  disabled={estado === 'agotado'}
                  className={`btn btn-sm btn-block tarjeta-agregar ${estado === 'agotado' ? 'btn-grey' : 'btn-success'}`}
                  title={agregados ? `Ya hay ${agregados} en ${DESTINO[origen]}` : undefined}
                  aria-label={`Agregar ${p.descripcion}${agregados ? ` (ya hay ${agregados})` : ''}`}
                  onClick={() => onAgregar(p)}
                >
                  <i className={`ace-icon fa fa-${estado === 'agotado' ? 'ban' : 'plus'}`} aria-hidden="true" />{' '}
                  <span className="tarjeta-agregar-texto">{estado === 'agotado' ? 'Agotado' : 'Agregar'}</span>
                  {agregados > 0 && <span className="badge tarjeta-agregados">{agregados}</span>}
                </button>
              </article>
            );
          })}
        </div>
      )}

      {ficha && <FichaCatalogoModal origen={origen} producto={ficha} agregados={enCotizacion.get(ficha.id) ?? 0} onAgregar={onAgregar} onCerrar={() => verFicha(undefined)} />}

      {!!datos?.total && (
        <div className="catalogo-pie">
          <label className="catalogo-por-pagina">
            Mostrar{' '}
            <select
              className="form-control input-sm"
              value={vista.porPagina}
              onChange={(e) => {
                ajustarVista({ porPagina: Number(e.target.value) });
                irA(1);
              }}
            >
              {POR_PAGINA.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>{' '}
            registros
          </label>
          <small className="text-muted">
            Mostrando registros del {desde} al {hasta} de un total de {datos.total}
          </small>
          <Paginacion pagina={datos.pagina} paginas={datos.paginas} onCambiar={irA} />
        </div>
      )}
    </div>
  );
}
