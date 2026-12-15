import {Pendientes} from '../reportes/ReporteCotizaciones';
import { iconoProducto } from '@/features/tienda/perfil';
import {perfil} from '../tienda/perfil';
import { Link } from 'react-router';
import { SECCIONES } from '@/config/navegacion';
import { useAuth } from '@/features/auth/AuthContext';
import { useProductos, useResumenProductos } from '@/features/productos/hooks';
import type { AlertaProducto, Producto } from '@/features/productos/types';
import { Infobox } from '@/shared/components/Infobox';
import { Widget } from '@/shared/components/Widget';
import { LineasEsqueleto } from '@/shared/components/Cargando';
import { FlujoVentas } from './FlujoVentas';

// Panel de inicio: indicadores, accesos rápidos y productos que necesitan atención.
export function InicioPage() {
  const { usuario, puede } = useAuth();
  const verProductos = puede('productos');
  const verVentas = puede('ventas') || puede('nueva_venta') || puede('arqueo');
  const resumen = useResumenProductos(verProductos);
  const r = resumen.data;

  const accesos = SECCIONES.filter((s) => s.ruta !== '/' && !s.oculta && s.disponible && puede(s.permiso));

  return (
    <>
      <p className="bienvenida">
        Hola, <strong>{usuario?.nombre}</strong>. Este es el estado de tu tienda hoy.
      </p>

      {verVentas && <FlujoVentas />}
      {perfil.cotizaciones&&puede("cotizaciones")&&<Pendientes/>}

      {verProductos && (
        <>
          <h4 className="header smaller lighter blue flujo-titulo">
            <i className={`ace-icon fa fa-${iconoProducto()}`} aria-hidden="true" /> Inventario
            <small>{r ? ` · ${r.total} productos activos` : ''}</small>
          </h4>
          <div className="infobox-container fila-indicadores">
            <Infobox
              color="green"
              porcentaje={r && r.total ? ((r.total - r.agotados - r.stockBajo) / r.total) * 100 : undefined}
              valor={r && `${r.total - r.agotados - r.stockBajo} de ${r.total}`}
              titulo="Con stock suficiente"
              ayuda="Productos por encima del mínimo."
            />
            <Infobox color="grey" icono="times-circle" valor={r?.agotados} titulo="Agotados" ayuda="Productos sin stock." />
            <Infobox color="orange" icono="exclamation-triangle" valor={r?.stockBajo} titulo="Con stock bajo" ayuda="En o bajo el mínimo." />
          </div>
        </>
      )}

      <div className="row">
        <div className="col-md-4">
          <Widget titulo="Accesos rápidos" icono="bolt">
            <div className="accesos-rapidos">
              {accesos.map((s) => (
                <Link key={s.ruta} to={s.ruta} replace className="acceso-rapido">
                  <i className={`ace-icon fa fa-${s.icono}`} aria-hidden="true" />
                  {s.titulo}
                </Link>
              ))}
              {accesos.length === 0 && <p className="text-muted">No tienes secciones asignadas todavía.</p>}
            </div>
          </Widget>
        </div>
        {verProductos && (
          <>
            <div className="col-md-4">
              <ListaAtencion titulo="Stock bajo" icono="exclamation-triangle" alerta="stock_bajo" vacio="Todo el stock está en orden." />
            </div>
            <div className="col-md-4">
              <ListaAtencion titulo="Agotados" icono="times-circle" alerta="agotados" vacio="No hay productos agotados." />
            </div>
          </>
        )}
      </div>
    </>
  );
}

interface PropsLista {
  titulo: string;
  icono: string;
  alerta: AlertaProducto;
  vacio: string;
}

function ListaAtencion({ titulo, icono, alerta, vacio }: PropsLista) {
  const { data, isLoading } = useProductos({ q: '', pagina: 1, porPagina: 5, alerta });

  return (
    <Widget
      titulo={titulo}
      icono={icono}
      sinRelleno
      acciones={
        <Link to="/productos" replace className="btn-enlace">
          Ver todos <i className="ace-icon fa fa-angle-right" aria-hidden="true" />
        </Link>
      }
    >
      {isLoading ? (
        <div className="padding-8">
          <LineasEsqueleto lineas={5} />
        </div>
      ) : !data?.datos.length ? (
        <p className="padding-8 text-muted">
          <i className="ace-icon fa fa-check-circle green" aria-hidden="true" /> {vacio}
        </p>
      ) : (
        <table className="table table-condensed tabla-atencion">
          <tbody>
            {data.datos.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong className="producto-nombre">{p.descripcion}</strong>
                  <small className="producto-sub">{p.codigo}</small>
                </td>
                <td className="text-right">{detalle(p, alerta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Widget>
  );
}

function detalle(p: Producto, _alerta: AlertaProducto) {
  return <span className={`badge ${p.existencia === 0 ? 'badge-danger' : 'badge-warning'}`}>{p.existencia} unid.</span>;
}
