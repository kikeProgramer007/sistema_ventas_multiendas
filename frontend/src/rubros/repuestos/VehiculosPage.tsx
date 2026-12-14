import { useMemo, useState } from 'react';
import { useListado } from '@/shared/hooks/useListado';
import { useFiltros } from '@/shared/hooks/useFiltros';
import { exportar } from '@/shared/utils/exportar';
import { paginarLocal } from '@/shared/utils/paginarLocal';
import { BarraFiltros, CampoFiltro } from '@/shared/components/BarraFiltros';
import { BotonesFila } from '@/shared/components/BotonesFila';
import { TablaPaginada, valorDeColumna, type Columna } from '@/shared/components/TablaPaginada';
import { Tooltip } from '@/shared/components/Tooltip';
import { Widget } from '@/shared/components/Widget';
import { useVehiculos, type Version } from './vehiculos';
import { VehiculoModal } from './VehiculoModal';

interface Filtros {
  marca: string;
  compatibles: '' | 'con' | 'sin';
}

function textoBuscable(v: Version) {
  return [
    v.etiqueta,
    v.modelo?.marca.nombre,
    v.modelo?.nombre,
    v.motor,
    v.desde,
    v.hasta,
    ...v.aplicaciones.map((a) => `${a.repuesto.producto.codigo} ${a.repuesto.producto.descripcion}`),
  ].join(' ');
}

export function VehiculosPage() {
  const lista = useVehiculos();
  const listado = useListado(10);
  const filtros = useFiltros<Filtros>({ marca: '', compatibles: '' }, listado.reiniciarPagina);
  const aplicado = filtros.aplicados;
  // undefined = modal cerrado | null = nueva | Version = editando
  const [enModal, setEnModal] = useState<Version | null | undefined>(undefined);

  const marcas = useMemo(() => {
    const nombres = new Set<string>();
    for (const v of lista.data ?? []) if (v.modelo?.marca.nombre) nombres.add(v.modelo.marca.nombre);
    return [...nombres].sort((a, b) => a.localeCompare(b, 'es'));
  }, [lista.data]);

  const filtradas = useMemo(() => {
    return lista.data?.filter((v) => {
      if (aplicado.marca === '__sin__' && v.modelo) return false;
      if (aplicado.marca && aplicado.marca !== '__sin__' && v.modelo?.marca.nombre !== aplicado.marca) return false;
      if (aplicado.compatibles === 'con' && v.aplicaciones.length === 0) return false;
      if (aplicado.compatibles === 'sin' && v.aplicaciones.length > 0) return false;
      return true;
    });
  }, [lista.data, aplicado.marca, aplicado.compatibles]);

  const columnas: Columna<Version>[] = [
    {
      titulo: 'Referencia',
      orden: 'etiqueta',
      valorOrden: (v) => v.etiqueta,
      celda: (v) => <strong className="producto-nombre">{v.etiqueta}</strong>,
    },
    {
      titulo: 'Marca y modelo',
      orden: 'modelo',
      valorOrden: (v) => (v.modelo ? `${v.modelo.marca.nombre} ${v.modelo.nombre}` : ''),
      celda: (v) => (v.modelo ? `${v.modelo.marca.nombre} ${v.modelo.nombre}` : <span className="text-muted">Sin clasificar</span>),
    },
    { titulo: 'Motor', orden: 'motor', valorOrden: (v) => v.motor ?? '', ocultarEnMovil: true, celda: (v) => v.motor || <span className="text-muted">—</span> },
    {
      titulo: 'Años',
      orden: 'desde',
      valorOrden: (v) => v.desde ?? 0,
      celda: (v) => `${v.desde ?? '…'} – ${v.hasta ?? '…'}`,
    },
    {
      titulo: 'Repuestos compatibles',
      ocultarEnMovil: true,
      celda: (v) =>
        v.aplicaciones.length ? (
          v.aplicaciones.map(({ repuesto: { producto: p } }) => (
            <div key={p.codigo}>
              {p.codigo} · {p.descripcion} ({p.existencia} en stock)
            </div>
          ))
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      titulo: 'Acciones',
      className: 'col-acciones',
      celda: (v) => <BotonesFila nombre={v.etiqueta} onEditar={() => setEnModal(v)} />,
    },
  ];

  return (
    <>
      <Widget
        titulo="Versiones y compatibilidades"
        icono="truck"
        acciones={
          <Tooltip texto="Registrar una versión nueva">
            <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setEnModal(null)}>
              <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nueva versión
            </button>
          </Tooltip>
        }
      >
        <BarraFiltros
          onConsultar={filtros.aplicar}
          hayCambios={filtros.hayCambios}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion="Vehículos"
          archivo="vehiculos"
          exportar={(formato) =>
            exportar('/vehiculos/exportar', formato, {
              q: listado.parametros.q,
              marca: aplicado.marca || undefined,
              compatibles: aplicado.compatibles || undefined,
            })
          }
        >
          <CampoFiltro etiqueta="Marca" id="f-marca" ancho="md">
            <select id="f-marca" className="form-control input-sm" value={filtros.borrador.marca} onChange={(e) => filtros.cambiar('marca', e.target.value)}>
              <option value="">Todas</option>
              {marcas.map((marca) => (
                <option key={marca} value={marca}>
                  {marca}
                </option>
              ))}
              <option value="__sin__">Sin clasificar</option>
            </select>
          </CampoFiltro>
          <CampoFiltro etiqueta="Repuestos" id="f-compatibles" ancho="md">
            <select
              id="f-compatibles"
              className="form-control input-sm"
              value={filtros.borrador.compatibles}
              onChange={(e) => filtros.cambiar('compatibles', e.target.value as Filtros['compatibles'])}
            >
              <option value="">Todos</option>
              <option value="con">Con repuestos</option>
              <option value="sin">Sin repuestos</option>
            </select>
          </CampoFiltro>
        </BarraFiltros>
        <TablaPaginada
          ocultarBuscador
          columnas={columnas}
          resultado={paginarLocal(filtradas, listado.parametros, textoBuscable, valorDeColumna(columnas))}
          cargando={lista.isFetching}
          error={lista.isError ? lista.error : null}
          claveFila={(v) => v.etiqueta}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
          orden={listado.orden}
          onOrdenar={listado.ordenar}
        />
      </Widget>
      {enModal !== undefined && <VehiculoModal version={enModal} onCerrar={() => setEnModal(undefined)} onGuardado={() => lista.refetch()} />}
    </>
  );
}
