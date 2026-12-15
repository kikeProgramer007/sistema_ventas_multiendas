import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { Modal } from '@/shared/components/Modal';
import { iconoProducto } from '@/features/tienda/perfil';
import { aMonto } from '../ventas/dinero';
import type { ResumenRepuesto } from '../ventas/types';
import { DESTINO, ESTADO_STOCK, estadoStock, type OrigenCatalogo, type ProductoCatalogo } from './CatalogoProductos';
import { ChipsCodigos } from './ChipsCodigos';

interface Ficha extends ProductoCatalogo {
  etiquetas: { detalle: string; fabricante: string };
  repuesto?: ResumenRepuesto;
}

interface Props {
  producto: ProductoCatalogo;
  origen: OrigenCatalogo;
  /** Cantidad que ya está en la cotización o en la venta. */
  agregados: number;
  onAgregar: (p: ProductoCatalogo) => void;
  onCerrar: () => void;
}

// "Ver información" del catálogo: imagen grande y los datos que pregunta el cliente
// (códigos de tienda, producto, OEM y referencia, marca, medidas, estante, vehículos compatibles, stock y precio).
export function FichaCatalogoModal({ origen, producto, agregados, onAgregar, onCerrar }: Props) {
  const ficha = useQuery({
    queryKey: [origen, 'catalogo', 'ficha', producto.id],
    queryFn: () => http<Ficha>(`/${origen}/catalogo/` + producto.id),
  });
  const p: Ficha | ProductoCatalogo = ficha.data ?? producto;
  const r = ficha.data?.repuesto;
  const etiquetas = ficha.data?.etiquetas;
  const filas: [string, string | undefined][] = [
    [r ? 'Código de tienda' : 'Código', p.codigo],
    ['Categoría', p.categoria],
    ['Presentación', p.presentacion],
    ...(r
      ? ([
          ['Código de producto', r.parte],
          ['Marca', r.marca],
          ['Código OEM', r.oem],
          ['Código de referencia', r.referencias?.join(', ')],
          ['Medidas internas', r.medidas],
          ['Ubicación', r.ubicacion],
        ] as [string, string | undefined][])
      : ([
          [etiquetas?.fabricante ?? 'Fabricante', p.fabricante],
          [etiquetas?.detalle ?? 'Detalle', p.detalle],
        ] as [string, string][])),
  ];

  return (
    <Modal
      abierto
      tamano="lg"
      icono="info-circle"
      titulo={p.descripcion}
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-white btn-default" onClick={onCerrar}>
            <i className="ace-icon fa fa-times" aria-hidden="true" /> Cerrar
          </button>
          <button
            type="button"
            className="btn btn-sm btn-success"
            disabled={p.existencia <= 0}
            onClick={() => {
              onAgregar(producto);
              onCerrar();
            }}
          >
            <i className="ace-icon fa fa-plus" aria-hidden="true" /> {agregados ? `Agregar otro (ya hay ${agregados})` : `Agregar a ${DESTINO[origen]}`}
          </button>
        </>
      }
    >
      <div className="row ficha-catalogo">
        <div className="col-sm-5">
          <div className="ficha-catalogo-imagen">
            {p.imagen ? (
              <img src={p.imagen} alt={p.descripcion} />
            ) : (
              <span className="tarjeta-sin-imagen">
                <i className={`ace-icon fa fa-${iconoProducto()}`} aria-hidden="true" />
                <small>Sin imagen</small>
              </span>
            )}
          </div>
        </div>
        <div className="col-sm-7">
          <div className="ficha-catalogo-precio">
            <strong>Bs {aMonto(p.precioCentavos)}</strong>
            <span className={`label ${ESTADO_STOCK[estadoStock(p)].clase}`}>
              {p.existencia > 0 ? `DISPONIBLE ${p.existencia}` : 'AGOTADO'}
            </span>
          </div>
          {(p.codigos?.length ?? 0) > 0 && <ChipsCodigos codigo={p.codigo} codigos={p.codigos ?? []} fabricante={p.fabricante} />}
          {r?.articulo && <p className="ficha-catalogo-articulo">{r.articulo}</p>}
          <div className="profile-user-info profile-user-info-striped">
            {filas
              .filter(([, v]) => v)
              .map(([nombre, valor]) => (
                <div className="profile-info-row" key={nombre}>
                  <div className="profile-info-name">{nombre}</div>
                  <div className="profile-info-value">{valor}</div>
                </div>
              ))}
          </div>
          {r && (
            <div className="ficha-catalogo-vehiculos">
              <h5>
                <i className="ace-icon fa fa-truck" aria-hidden="true" /> Vehículos compatibles
              </h5>
              {r.compatibles.length ? (
                <ul className="list-unstyled">
                  {r.compatibles.map((c) => (
                    <li key={c.vehiculo}>
                      <i className="ace-icon fa fa-check green" aria-hidden="true" /> {c.vehiculo}
                    </li>
                  ))}
                </ul>
              ) : (
                <small className="text-muted">Sin vehículos registrados.</small>
              )}
            </div>
          )}
          {ficha.isLoading && (
            <small className="text-muted">
              <i className="ace-icon fa fa-spinner fa-spin" aria-hidden="true" /> Cargando datos…
            </small>
          )}
          {ficha.error && <div className="alert alert-danger alerta-compacta">{(ficha.error as Error).message}</div>}
        </div>
      </div>
    </Modal>
  );
}
