import { useState, type ReactNode } from 'react';
import { notificar } from '@/shared/utils/notificar';
import { descargarArchivo, nombreConFecha, type FormatoExportacion } from '@/shared/utils/exportar';
import { ReportePdfModal } from '@/features/reportes/ReportePdfModal';
import { Tooltip } from './Tooltip';

interface Props {
  /** Campos de filtro (usar <CampoFiltro>). */
  children?: ReactNode;
  /** Botón "Consultar": aplica los filtros elegidos. Sin él, los filtros se aplican al momento. */
  onConsultar?: () => void;
  /** Hay filtros elegidos sin aplicar: el botón se resalta. */
  hayCambios?: boolean;
  busqueda: string;
  onBuscar: (texto: string) => void;
  /** Descarga el documento con los filtros aplicados. Sin esto no se muestran PDF ni Excel. */
  exportar?: (formato: FormatoExportacion) => Promise<Blob>;
  /** Título del PDF en la vista previa y nombre base del archivo (ej: "Historial de ventas", "ventas"). */
  tituloExportacion?: string;
  archivo?: string;
}

/**
 * Barra compacta arriba de la tabla: filtros con su etiqueta, "Consultar", buscador
 * y botones PDF / Excel que exportan exactamente lo filtrado.
 */
export function BarraFiltros({ children, onConsultar, hayCambios, busqueda, onBuscar, exportar, tituloExportacion = 'Reporte', archivo = 'reporte' }: Props) {
  const [verPdf, setVerPdf] = useState(false);
  const [descargando, setDescargando] = useState(false);

  const excel = async () => {
    if (!exportar) return;
    setDescargando(true);
    try {
      descargarArchivo(await exportar('excel'), `${nombreConFecha(archivo)}.xlsx`);
      notificar.exito('Excel descargado');
    } catch (e) {
      notificar.error(e, 'No se pudo generar el Excel');
    } finally {
      setDescargando(false);
    }
  };

  return (
    <div className="barra-filtros">
      {(children || onConsultar) && (
        <div className="barra-filtros-campos">
          {children}
          {onConsultar && (
            <div className="campo-filtro campo-filtro-boton">
              <Tooltip texto={hayCambios ? 'Hay cambios: pulsa para actualizar' : 'Aplicar filtros'}>
                <button type="button" className={`btn btn-sm btn-primary${hayCambios ? ' con-cambios' : ''}`} onClick={onConsultar}>
                  <i className="ace-icon fa fa-filter" aria-hidden="true" /> Consultar
                </button>
              </Tooltip>
            </div>
          )}
        </div>
      )}
      <div className="barra-filtros-derecha">
        {/* Sin etiqueta: la barra alinea todo por abajo, así queda a la par de los filtros (aria-label lo nombra). */}
        <div className="campo-filtro campo-filtro-buscar">
          <span className="input-icon block">
            <input type="search" className="form-control input-sm" placeholder="Buscar…" aria-label="Buscar" value={busqueda} onChange={(e) => onBuscar(e.target.value)} />
            <i className="ace-icon fa fa-search" aria-hidden="true" />
          </span>
        </div>
        {exportar && (
          <div className="campo-filtro campo-filtro-boton botones-exportar">
            <Tooltip texto="Ver PDF">
              <button type="button" className="btn btn-sm btn-white btn-danger" onClick={() => setVerPdf(true)}>
                <i className="ace-icon fa fa-file-pdf-o" aria-hidden="true" /> PDF
              </button>
            </Tooltip>
            <Tooltip texto="Descargar Excel">
              <button type="button" className="btn btn-sm btn-white btn-success" onClick={() => void excel()} disabled={descargando}>
                <i className={`ace-icon fa ${descargando ? 'fa-spinner fa-spin' : 'fa-file-excel-o'}`} aria-hidden="true" /> Excel
              </button>
            </Tooltip>
          </div>
        )}
      </div>
      {verPdf && exportar && (
        <ReportePdfModal titulo={tituloExportacion} nombreArchivo={`${nombreConFecha(archivo)}.pdf`} cargar={() => exportar('pdf')} onCerrar={() => setVerPdf(false)} />
      )}
    </div>
  );
}

/** Un filtro con su etiqueta arriba (ej: "Estado" + select). */
export function CampoFiltro({ etiqueta, id, children, ancho }: { etiqueta: string; id?: string; children: ReactNode; ancho?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className={`campo-filtro${ancho ? ` campo-filtro-${ancho}` : ''}`}>
      <label htmlFor={id}>{etiqueta}</label>
      {children}
    </div>
  );
}
