import { useState } from 'react';
import { useListado } from '@/shared/hooks/useListado';
import { useFiltros } from '@/shared/hooks/useFiltros';
import { exportar } from '@/shared/utils/exportar';
import { BarraFiltros, CampoFiltro } from '@/shared/components/BarraFiltros';
import { CampoPeriodo } from '@/shared/components/CampoPeriodo';
import { PERIODOS, type Periodo } from '@/shared/utils/periodos';
import { notificar } from '@/shared/utils/notificar';
import { iniciales } from '@/shared/utils/texto';
import { BotonesFila } from '@/shared/components/BotonesFila';
import { TablaPaginada, type Columna } from '@/shared/components/TablaPaginada';
import { Tooltip } from '@/shared/components/Tooltip';
import { Widget } from '@/shared/components/Widget';
import { useClientes, useDesactivarCliente } from './hooks';
import { ClienteModal } from './ClienteModal';
import type { Cliente } from './types';

interface Filtros {
  compras: '' | 'con' | 'sin';
  periodo: Periodo;
}

export function ClientesPage() {
  const listado = useListado(10);
  const filtros = useFiltros<Filtros>({ compras: '', periodo: PERIODOS.todo() }, listado.reiniciarPagina);
  const f = filtros.aplicados;
  const parametros = { compras: f.compras || undefined, desde: f.periodo.desde || undefined, hasta: f.periodo.hasta || undefined };
  const consulta = useClientes({ ...listado.parametros, ...parametros });
  const desactivar = useDesactivarCliente();
  // undefined = modal cerrado | null = nuevo | Cliente = editando
  const [enModal, setEnModal] = useState<Cliente | null | undefined>(undefined);

  const eliminar = async (c: Cliente) => {
    const texto = c.ventas > 0
      ? `"${c.nombre}" tiene ${c.ventas} venta(s). Sus ventas se conservan, pero ya no podrás elegirlo en ventas nuevas.`
      : `"${c.nombre}" ya no aparecerá en la lista de clientes.`;
    if (!(await notificar.confirmar('¿Eliminar cliente?', texto, 'Sí, eliminar'))) return;
    try {
      await desactivar.mutateAsync(c.id);
      notificar.exito('Cliente eliminado');
    } catch (error) {
      notificar.error(error);
    }
  };

  const columnas: Columna<Cliente>[] = [
    {
      titulo: 'Cliente',
      orden: 'nombre',
      celda: (c) => (
        <div className="celda-persona">
          <span className="avatar-iniciales">{iniciales(c.nombre)}</span>
          <span>
            <strong className="producto-nombre">{c.nombre}</strong>
            {c.esGeneral && <small className="producto-sub">Se usa en ventas sin cliente</small>}
          </span>
        </div>
      ),
    },
    { titulo: 'Teléfono', orden: 'telefono', celda: (c) => c.telefono || <span className="text-muted">—</span> },
    { titulo: 'Dirección', orden: 'direccion', ocultarEnMovil: true, celda: (c) => c.direccion || <span className="text-muted">—</span> },
    { titulo: 'Compras', ocultarEnMovil: true, className: 'text-center', celda: (c) => <span className={`badge ${c.ventas ? 'badge-info' : 'badge-grey'}`}>{c.ventas}</span> },
    { titulo: 'Total comprado (Bs)', ocultarEnMovil: true, className: 'text-right', celda: (c) => (c.ventas ? <strong>{c.totalComprado}</strong> : <span className="text-muted">—</span>) },
    {
      titulo: 'Acciones',
      className: 'col-acciones',
      celda: (c) => (
        <BotonesFila
          nombre={c.nombre}
          onEditar={() => setEnModal(c)}
          onEliminar={c.esGeneral ? undefined : () => eliminar(c)}
          deshabilitado={desactivar.isPending}
        />
      ),
    },
  ];

  return (
    <>
      <Widget
        titulo="Lista de clientes"
        icono="users"
        acciones={
          <Tooltip texto="Nuevo cliente">
            <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setEnModal(null)}>
              <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nuevo cliente
            </button>
          </Tooltip>
        }
      >
        <BarraFiltros
          onConsultar={filtros.aplicar}
          hayCambios={filtros.hayCambios}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion="Clientes"
          archivo="clientes"
          exportar={(formato) => exportar('/clientes/exportar', formato, { ...parametros, q: listado.parametros.q, orden: listado.parametros.orden, dir: listado.parametros.dir })}
        >
          <CampoFiltro etiqueta="Compras" id="f-compras" ancho="md">
            <select id="f-compras" className="form-control input-sm" value={filtros.borrador.compras} onChange={(e) => filtros.cambiar('compras', e.target.value as Filtros['compras'])}>
              <option value="">Todos</option>
              <option value="con">Con compras</option>
              <option value="sin">Sin compras</option>
            </select>
          </CampoFiltro>
          <CampoFiltro etiqueta="Período de compras" ancho="md">
            <CampoPeriodo valor={filtros.borrador.periodo} onCambiar={(p) => filtros.cambiar('periodo', p)} />
          </CampoFiltro>
        </BarraFiltros>
        <TablaPaginada
          ocultarBuscador
          columnas={columnas}
          resultado={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.isError ? consulta.error : null}
          claveFila={(c) => c.id}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
          orden={listado.orden}
          onOrdenar={listado.ordenar}
        />
      </Widget>
      {enModal !== undefined && <ClienteModal cliente={enModal} onCerrar={() => setEnModal(undefined)} />}
    </>
  );
}

