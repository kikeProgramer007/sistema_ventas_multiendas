import { Widget } from '@/shared/components/Widget';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { perfil } from '@/features/tienda/perfil';
import { useAuth } from '../auth/AuthContext';
import { configuracionApi } from '../configuracion/api';
import type { Servicio } from '../servicios/api';
import { BuscadorProductos } from '../ventas/BuscadorProductos';
import type { ProductoVenta } from '../ventas/types';
import './cotizaciones.css';

type Cliente = { id: number; nombre: string };
type Linea = {
  productoId?: number;
  servicioId?: number;
  descripcion: string;
  cantidad: number;
  precioCentavos: number;
  descuentoCentavos: number;
  /** Stock del producto cuando se agregó o se leyó la cotización (null/undefined = servicio o desconocido). */
  existencia?: number | null;
};
type Documento = {
  revision: number;
  id: number;
  nombreCliente: string;
  clienteId: number;
  estado: string;
  totalCentavos: number;
  fecha: string;
  vence: string;
  observaciones: string;
  detalles: Linea[];
  ventaId?: number;
  historial: { estado: string; fecha: string }[];
};
const bs = (n: number) => (n / 100).toFixed(2);
const neto = (l: Linea) => l.cantidad * l.precioCentavos - l.descuentoCentavos;
const fecha = (s: string) => new Date(s).toLocaleDateString('es-BO');
const numero = (id: number) => 'COT-' + String(id).padStart(6, '0');
/** Unidades que faltan para cubrir la línea con el stock actual (0 = alcanza o no aplica). */
const faltante = (l: Linea) => (l.productoId && l.existencia != null && l.cantidad > l.existencia ? l.cantidad - l.existencia : 0);

/** Aviso de stock por línea: se ve al cotizar, antes de que el cliente llegue a la caja. */
function AvisoStock({ l }: { l: Linea }) {
  const falta = faltante(l);
  if (!falta) return null;
  return (
    <span className="label label-warning arrowed-in-right" title={`Hay ${l.existencia} en stock`}>
      <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" />{' '}
      {l.existencia === 0 ? 'Sin stock' : `Faltan ${falta}`}
    </span>
  );
}
/** Mensaje general cuando alguna línea no alcanza. */
function AlertaStock({ lineas, texto }: { lineas: Linea[]; texto: string }) {
  const sinStock = lineas.filter((l) => faltante(l) > 0);
  if (!sinStock.length) return null;
  return (
    <div className="alert alert-warning aviso-stock-cotizacion" role="status">
      <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> {texto}{' '}
      <strong>{sinStock.map((l) => l.descripcion).join(', ')}</strong>
    </div>
  );
}

function useBuscar<T>(ruta: string, q: string, enabled = true) {
  return useQuery({
    queryKey: ['cotizaciones', ruta, q],
    queryFn: () => http<T[]>('/cotizaciones/' + ruta + '?q=' + encodeURIComponent(q)),
    enabled,
    retry: false,
  });
}
export function CotizacionesPage() {
  const { puede } = useAuth();
  const [antes, pagina] = useState<number>();
  const [filtro, filtrarHistorial] = useState('');
  const [edicion, editarBorrador] = useState<{ id: number; revision: number }>();
  const lista = useQuery({
    queryKey: ['cotizaciones', antes, filtro],
    queryFn: () => http<Documento[]>('/cotizaciones?q=' + encodeURIComponent(filtro) + (antes ? '&antes=' + antes : '')),
  });
  const tienda = useQuery({ queryKey: ['marca-cotizacion'], queryFn: configuracionApi.obtener }).data;
  const [enfocar, reenfocar] = useState(0);
  const [nombre, filtrar] = useState('');
  const [cliente, elegir] = useState<Cliente>({ id: 1, nombre: 'Público general' });
  const clientes = useBuscar<Cliente>('clientes', nombre, !!nombre);
  const servicios = useQuery({
    queryKey: ['servicios'],
    queryFn: () => http<Servicio[]>('/servicios'),
    enabled: perfil.servicios,
  });
  const [lineas, poner] = useState<Linea[]>([]);
  const [dias, plazo] = useState(perfil.diasCotizacion);
  const [nota, anotar] = useState('');
  const [error, avisar] = useState('');
  const [ocupado, esperar] = useState(false);
  const [actual, ver] = useState<number>();
  const [metodo, pagar] = useState('efectivo');
  const doc = lista.data?.find((c) => c.id === actual);
  function editar(i: number, cambio: Partial<Linea>) {
    poner(lineas.map((l, j) => (i === j ? { ...l, ...cambio } : l)));
  }
  function agregar(l: Linea) {
    const i = lineas.findIndex((x) => (l.productoId ? x.productoId === l.productoId : x.servicioId === l.servicioId));
    if (i === -1) poner([...lineas, l]);
    else editar(i, { cantidad: lineas[i].cantidad + 1 });
  }
  function agregarProducto(p: ProductoVenta) {
    agregar({
      productoId: p.id,
      descripcion: p.codigo + ' · ' + p.descripcion,
      precioCentavos: p.precioCentavos,
      cantidad: 1,
      descuentoCentavos: 0,
      existencia: p.existencia,
    });
    reenfocar((n) => n + 1);
  }
  async function enviar(ruta: string, body: object) {
    if (ocupado) return;
    if (!ruta && nombre.trim()) {
      avisar('Selecciona un cliente de los resultados o limpia la búsqueda antes de guardar.');
      return;
    }
    esperar(true);
    avisar('');
    try {
      const r = await http<{ id: number }>('/cotizaciones' + ruta, { method: 'POST', body });
      if (!ruta) {
        poner([]);
        editarBorrador(undefined);
        filtrarHistorial('');
        plazo(perfil.diasCotizacion);
        anotar('');
        elegir({ id: 1, nombre: 'Público general' });
        pagina(undefined);
        ver(r.id);
      }
      await lista.refetch();
    } catch (e) {
      avisar((e as Error).message);
    } finally {
      esperar(false);
    }
  }
  function guardar(borrador: boolean) {
    const items = lineas.map((l) => ({
      cantidad: l.cantidad,
      descuento: bs(l.descuentoCentavos),
      ...(l.productoId
        ? { tipo: 'producto', productoId: l.productoId, precioEsperado: bs(l.precioCentavos) }
        : { tipo: 'servicio', servicioId: l.servicioId, precio: bs(l.precioCentavos) }),
    }));
    void enviar('', { items, dias, clienteId: cliente.id, observaciones: nota, borrador, editar: edicion });
  }
  function duplicar(c: Documento, editar = false) {
    editarBorrador(editar ? { id: c.id, revision: c.revision } : undefined);
    plazo(editar ? Math.max(1, Math.round((Date.parse(c.vence) - Date.parse(c.fecha)) / 86400000)) : perfil.diasCotizacion);
    filtrar('');
    elegir({ id: c.clienteId, nombre: c.nombreCliente });
    poner(c.detalles);
    anotar(c.observaciones);
    ver(undefined);
    avisar('');
    window.scrollTo(0, 0);
  }
  const total = lineas.reduce((n, l) => n + neto(l), 0);
  const cambiar = (estado: string) => void enviar('/' + actual + '/estado', { estado });
  return (
    <div className="cotiza">
      <Widget icono="file-text-o" titulo={edicion ? 'Editar borrador · ' + numero(edicion.id) : 'Nueva cotización'}>
        {edicion && (
          <button
            className="btn btn-sm btn-default"
            onClick={() => {
              editarBorrador(undefined);
              poner([]);
              anotar('');
              plazo(perfil.diasCotizacion);
              elegir({ id: 1, nombre: 'Público general' });
            }}
          >
            Cancelar edición
          </button>
        )}
        <div className="row">
          <label className="col-sm-8">
            Cliente · {cliente.nombre}
            <input
              className="form-control"
              placeholder="Buscar por nombre o teléfono"
              value={nombre}
              onChange={(e) => filtrar(e.target.value)}
            />
          </label>
          <label className="col-sm-4">
            Validez en días
            <input
              className="form-control"
              type="number"
              min="1"
              max="365"
              value={dias}
              onChange={(e) => plazo(+e.target.value)}
            />
          </label>
        </div>
        {nombre &&
          clientes.data?.map((c) => (
            <button
              className="btn btn-sm btn-default"
              key={c.id}
              onClick={() => {
                elegir(c);
                filtrar('');
              }}
            >
              {c.nombre}
            </button>
          ))}
        <div className="buscador-cotizacion">
          <BuscadorProductos origen="cotizaciones" conEmpaques={false} enfocar={enfocar} onAgregar={agregarProducto} />
        </div>
        {perfil.servicios && (
          <select
            className="form-control"
            value=""
            onChange={(e) => {
              const s = servicios.data?.find((s) => s.id === +e.target.value);
              if (s)
                agregar({
                  servicioId: s.id,
                  descripcion: s.nombre,
                  precioCentavos: s.precioCentavos,
                  cantidad: 1,
                  descuentoCentavos: 0,
                });
            }}
          >
            <option value="">Agregar servicio</option>
            {servicios.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        )}
        <div className="table-responsive">
          <table className="table table-bordered table-condensed table-striped">
            <thead>
              <tr>
                <th>Detalle</th>
                <th>Cant.</th>
                <th>Precio Bs</th>
                <th>Desc. Bs</th>
                <th>Total Bs</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lineas.map((l, i) => (
                <tr key={l.productoId ? 'p' + l.productoId : 's' + l.servicioId}>
                  <td>
                    {l.descripcion} <AvisoStock l={l} />
                  </td>
                  <td>
                    <input
                      aria-label="Cantidad"
                      type="number"
                      min="1"
                      value={l.cantidad}
                      onChange={(e) => editar(i, { cantidad: +e.target.value })}
                    />
                  </td>
                  <td>
                    {l.servicioId ? (
                      <input
                        aria-label="Precio"
                        type="number"
                        min="0"
                        step=".01"
                        defaultValue={bs(l.precioCentavos)}
                        onChange={(e) => editar(i, { precioCentavos: Math.round(+e.target.value * 100) })}
                      />
                    ) : (
                      bs(l.precioCentavos)
                    )}
                  </td>
                  <td>
                    <input
                      aria-label="Descuento"
                      type="number"
                      min="0"
                      step=".01"
                      defaultValue={bs(l.descuentoCentavos)}
                      onChange={(e) => editar(i, { descuentoCentavos: Math.round(+e.target.value * 100) })}
                    />
                  </td>
                  <td>{bs(neto(l))}</td>
                  <td>
                    <button className="btn btn-sm btn-default" onClick={() => poner(lineas.filter((x) => x !== l))}>
                      Quitar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <textarea
          className="form-control"
          maxLength={500}
          placeholder="Observaciones y condiciones"
          value={nota}
          onChange={(e) => anotar(e.target.value)}
        />
        <AlertaStock lineas={lineas} texto="No hay stock suficiente de:" />
        <h4>Total Bs {bs(total)}</h4>
        <button className="btn btn-sm btn-default" disabled={ocupado || !lineas.length} onClick={() => guardar(true)}>
          Guardar borrador
        </button>
        <button className="btn btn-sm btn-primary" disabled={ocupado || !lineas.length} onClick={() => guardar(false)}>
          Emitir cotización
        </button>
      </Widget>
      {(error || lista.error || clientes.error) && (
        <div role="alert" className="alert alert-danger">
          {error || 'No se pudo completar la consulta'}
        </div>
      )}
      <Widget titulo="Historial" icono="history">
        <input
          className="form-control"
          value={filtro}
          onChange={(e) => {
            filtrarHistorial(e.target.value);
            pagina(undefined);
          }}
          placeholder="Buscar número, cliente o producto"
        />
        {lista.data?.length === 0 && <p>Sin cotizaciones</p>}
        {lista.data?.map((c) => (
          <button
            className="btn-enlace resultado"
            aria-pressed={actual === c.id}
            key={c.id}
            onClick={() => {
              ver(c.id);
              avisar('');
            }}
          >
            {numero(c.id)} · {c.nombreCliente} · {fecha(c.fecha)} · {c.estado} · Bs {bs(c.totalCentavos)}
          </button>
        ))}
        {antes && (
          <button className="btn btn-sm btn-default" onClick={() => pagina(undefined)}>
            Volver al inicio
          </button>
        )}
        {lista.data?.length === 40 && (
          <button className="btn btn-sm btn-default" onClick={() => pagina(lista.data?.at(-1)?.id)}>
            Anteriores
          </button>
        )}
      </Widget>
      {doc && (
        <Widget className="detalle-cot" titulo="Detalle de cotización" icono="file-text">
          <article>
            {tienda?.logo && <img src={tienda.logo} alt="" height={48} />}
            <h4>{tienda?.nombre}</h4>
            <p>
              {tienda?.direccion} · {tienda?.telefono}
            </p>
            <h4>
              {numero(doc.id)} · {doc.estado}
            </h4>
            <p>Cliente · {doc.nombreCliente}</p>
            <p>
              Emisión {fecha(doc.fecha)} · Válida hasta {fecha(doc.vence)}
            </p>
            <table className="table table-bordered table-condensed table-striped">
              <thead>
                <tr>
                  <th>Descripción</th>
                  <th>Cant.</th>
                  <th>Precio</th>
                  <th>Desc.</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {doc.detalles.map((l, i) => (
                  <tr key={i}>
                    <td>
                      {l.descripcion}{' '}
                      {['BORRADOR', 'PENDIENTE', 'APROBADA'].includes(doc.estado) && (
                        <span className="hidden-print">
                          <AvisoStock l={l} />
                        </span>
                      )}
                    </td>
                    <td>{l.cantidad}</td>
                    <td>{bs(l.precioCentavos)}</td>
                    <td>{bs(l.descuentoCentavos)}</td>
                    <td>{bs(neto(l))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h4>Total Bs {bs(doc.totalCentavos)}</h4>
            <p>{doc.observaciones}</p>
            <p>Precios sujetos a disponibilidad. Este documento no reserva stock.</p>
          </article>
          <p>{doc.historial.map((h) => fecha(h.fecha) + ' ' + h.estado).join(' / ')}</p>
          {doc.ventaId && <p>Venta registrada N.º {doc.ventaId}</p>}
          <button className="btn btn-sm btn-default" onClick={() => window.print()}>
            Imprimir / PDF
          </button>
          <a
            className="btn btn-sm btn-success"
            target="_blank"
            rel="noreferrer"
            href={
              'https://wa.me/?text=' +
              encodeURIComponent(
                [
                  tienda?.nombre,
                  numero(doc.id) + ' · ' + doc.estado,
                  doc.nombreCliente,
                  ...doc.detalles.map((l) => l.cantidad + ' × ' + l.descripcion + ' Bs ' + bs(neto(l))),
                  'Total Bs ' + bs(doc.totalCentavos),
                  'Válida hasta ' + fecha(doc.vence),
                  doc.observaciones,
                ].join('\n'),
              )
            }
          >
            WhatsApp
          </a>
          <button className="btn btn-sm btn-default" disabled={!!lineas.length || !!edicion} onClick={() => duplicar(doc)}>
            Duplicar
          </button>
          {doc.estado === 'BORRADOR' && (
            <button
              className="btn btn-sm btn-default"
              disabled={ocupado || !!lineas.length || !!edicion}
              onClick={() => duplicar(doc, true)}
            >
              Editar borrador
            </button>
          )}
          {doc.estado === 'PENDIENTE' && (
            <>
              <button className="btn btn-sm btn-default" disabled={ocupado} onClick={() => cambiar('APROBADA')}>
                Aprobar
              </button>
              <button className="btn btn-sm btn-default" disabled={ocupado} onClick={() => cambiar('RECHAZADA')}>
                Rechazar
              </button>
            </>
          )}
          {['BORRADOR', 'PENDIENTE', 'APROBADA'].includes(doc.estado) && (
            <button className="btn btn-sm btn-default" disabled={ocupado} onClick={() => cambiar('ANULADA')}>
              Anular
            </button>
          )}
          {['PENDIENTE', 'APROBADA'].includes(doc.estado) && (
            <AlertaStock lineas={doc.detalles} texto="Hoy no alcanza el stock para cobrar esta cotización:" />
          )}
          {doc.estado === 'APROBADA' && puede('nueva_venta') && (
            <div>
              <select value={metodo} onChange={(e) => pagar(e.target.value)}>
                <option value="efectivo">Efectivo</option>
                <option value="qr">QR</option>
              </select>
              <button
                className="btn btn-sm btn-primary"
                disabled={ocupado}
                onClick={() => {
                  if (confirm('¿Confirmas el cobro de Bs ' + bs(doc.totalCentavos) + ' por ' + metodo + '?'))
                    void enviar('/' + doc.id + '/venta', { pago: { metodo } });
                }}
              >
                Cobrar y convertir en venta
              </button>
            </div>
          )}
        </Widget>
      )}
    </div>
  );
}
