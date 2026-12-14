import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { http, httpArchivo } from '@/shared/api/http';
import { Modal } from '@/shared/components/Modal';
import { AlertaError } from '@/shared/components/AlertaError';
import { notificar } from '@/shared/utils/notificar';
import { descargarArchivo } from '@/shared/utils/exportar';

type Accion = 'crear' | 'actualizar' | 'sin_cambios' | 'error';
interface FilaRevisada {
  fila: number;
  codigo: string;
  descripcion: string;
  accion: Accion;
  errores: string[];
  avisos: string[];
  cambios: string[];
  stock: { cantidad: number; costo: string } | null;
}
interface Revision {
  resumen: { total: number; crear: number; actualizar: number; sin_cambios: number; error: number; conStock: number; stockOmitido: number };
  catalogosNuevos: { tipos: string[]; presentaciones: string[]; laboratorios: string[] };

  filas: FilaRevisada[];
}
interface Resultado {
  creados: number;
  actualizados: number;
  omitidos: number;
  lotes: number;
}

const api = {
  plantilla: (conProductos: boolean) => httpArchivo(`/productos/importar/plantilla${conProductos ? '?productos=1' : ''}`),
  revisar: (archivo: Blob) => http<Revision>('/productos/importar/revisar', { method: 'POST', archivo }),
  importar: (archivo: Blob) => http<Resultado>('/productos/importar', { method: 'POST', archivo }),
};

const ETIQUETA: Record<Accion, { texto: string; clase: string }> = {
  crear: { texto: 'Nuevo', clase: 'label-success' },
  actualizar: { texto: 'Actualizar', clase: 'label-info' },
  sin_cambios: { texto: 'Sin cambios', clase: 'label-grey' },
  error: { texto: 'Error', clase: 'label-danger' },
};
type Filtro = 'todas' | Accion;

// Registro masivo: descargar la plantilla, llenarla en Excel, revisar (vista previa) e importar.
export function ImportarProductosModal({ onCerrar }: { onCerrar: () => void }) {
  const qc = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [arrastrando, setArrastrando] = useState(false);
  const [descargando, setDescargando] = useState<'vacia' | 'productos' | null>(null);
  const revisar = useMutation({ mutationFn: api.revisar });
  const importar = useMutation({ mutationFn: api.importar });
  const r = revisar.data;

  const descargar = async (conProductos: boolean) => {
    setDescargando(conProductos ? 'productos' : 'vacia');
    try {
      descargarArchivo(await api.plantilla(conProductos), conProductos ? 'productos-para-actualizar.xlsx' : 'plantilla-productos.xlsx');
    } catch (e) {
      notificar.error(e);
    } finally {
      setDescargando(null);
    }
  };

  const elegir = (f: File | undefined) => {
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) return notificar.error('Elige un archivo de Excel .xlsx (si es .xls o .csv, guárdalo como .xlsx)');
    setArchivo(f);
    setFiltro('todas');
    revisar.reset();
    revisar.mutate(f);
  };

  const confirmar = async () => {
    if (!archivo || !r) return;
    const validas = r.resumen.crear + r.resumen.actualizar;
    if (r.resumen.error && !(await notificar.confirmar('Hay filas con error', `${r.resumen.error} fila(s) con error no se importarán. ¿Importar las ${validas} filas válidas?`, 'Sí, importar'))) return;
    try {
      const x = await importar.mutateAsync(archivo);
      notificar.exito(`Importación lista: ${x.creados} nuevos, ${x.actualizados} actualizados${x.lotes ? `, ${x.lotes} con stock` : ''}`);
      void qc.invalidateQueries({ queryKey: ['productos'] });
      void qc.invalidateQueries({ queryKey: ['catalogos'] });
      onCerrar();
    } catch (e) {
      notificar.error(e);
    }
  };

  const filas = r ? r.filas.filter((f) => filtro === 'todas' || f.accion === filtro) : [];
  const nuevos = r ? [...r.catalogosNuevos.tipos.map((n) => `Tipo: ${n}`), ...r.catalogosNuevos.presentaciones.map((n) => `Presentación: ${n}`), ...r.catalogosNuevos.laboratorios.map((n) => `Laboratorio: ${n}`)] : [];
  const validas = r ? r.resumen.crear + r.resumen.actualizar : 0;
  const ocupado = revisar.isPending || importar.isPending;

  return (
    <Modal
      abierto
      tamano="lg"
      icono="upload"
      titulo="Importar productos desde Excel"
      onCerrar={onCerrar}
      ocupado={ocupado}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar} disabled={importar.isPending}>Cancelar</button>
          <button type="button" className="btn btn-sm btn-primary" disabled={!validas || ocupado} onClick={() => void confirmar()}>
            <i className={`ace-icon fa ${importar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" />{' '}
            {validas ? `Importar ${validas} producto${validas === 1 ? '' : 's'}` : 'Importar'}
          </button>
        </>
      }
    >
      <div className="importar-pasos">
        <div className="importar-paso">
          <span className="importar-numero">1</span>
          <div>
            <strong>Descarga la plantilla y llénala en Excel</strong>
            <p className="text-muted">
              Una fila por producto. Si el código ya existe, se actualiza (celdas vacías no cambian nada).
              El stock inicial se carga <strong>una vez por producto</strong>, si está en cero y no tiene compras, ventas, lotes ni ajustes.
              Después, la mercadería entra con <strong>Nueva compra</strong>, que registra lotes con vencimiento.
            </p>
            <div className="importar-botones">
              <button type="button" className="btn btn-sm btn-white btn-success" onClick={() => void descargar(false)} disabled={!!descargando}>
                <i className={`ace-icon fa ${descargando === 'vacia' ? 'fa-spinner fa-spin' : 'fa-file-excel-o'}`} aria-hidden="true" /> Plantilla vacía
              </button>
              <button type="button" className="btn btn-sm btn-white btn-info" onClick={() => void descargar(true)} disabled={!!descargando}
                title="La plantilla con todos tus productos: cambia precios u otros datos y vuelve a importarla">
                <i className={`ace-icon fa ${descargando === 'productos' ? 'fa-spinner fa-spin' : 'fa-download'}`} aria-hidden="true" /> Mis productos (para actualizar)
              </button>
            </div>
          </div>
        </div>
        <div className="importar-paso">
          <span className="importar-numero">2</span>
          <div className="importar-paso-cuerpo">
            <strong>Sube el archivo y revisa antes de guardar</strong>
            <div
              className={`importar-zona${arrastrando ? ' arrastrando' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => entrada.current?.click()}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && entrada.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={(e) => { e.preventDefault(); setArrastrando(false); elegir(e.dataTransfer.files[0]); }}
            >
              <i className={`ace-icon fa ${revisar.isPending ? 'fa-spinner fa-spin' : 'fa-cloud-upload'} bigger-200`} aria-hidden="true" />
              {archivo ? (
                <span><strong>{archivo.name}</strong> · {revisar.isPending ? 'revisando…' : 'clic para elegir otro'}</span>
              ) : (
                <span>Arrastra aquí el Excel (.xlsx) o <u>haz clic para elegirlo</u></span>
              )}
              <input ref={entrada} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
          </div>
        </div>
      </div>

      {revisar.error && <AlertaError error={revisar.error} titulo="No se pudo revisar el archivo" />}

      {r && (
        <div className="importar-revision">
          <div className="importar-resumen" role="tablist">
            {([
              ['todas', `Todas (${r.resumen.total})`, 'btn-default'],
              ['crear', `Nuevos (${r.resumen.crear})`, 'btn-success'],
              ['actualizar', `Se actualizan (${r.resumen.actualizar})`, 'btn-info'],
              ['sin_cambios', `Sin cambios (${r.resumen.sin_cambios})`, 'btn-grey'],
              ['error', `Con error (${r.resumen.error})`, 'btn-danger'],
            ] as [Filtro, string, string][]).map(([valor, texto, color]) => (
              <button key={valor} type="button" role="tab" aria-selected={filtro === valor}
                className={`btn btn-xs ${filtro === valor ? color : `btn-white ${color}`}`}
                onClick={() => setFiltro(valor)}>
                {texto}
              </button>
            ))}
            {r.resumen.conStock > 0 && <span className="text-muted"><i className="ace-icon fa fa-cubes" aria-hidden="true" /> {r.resumen.conStock} con stock inicial</span>}
          </div>
          {r.resumen.stockOmitido > 0 && (
            <div className="alert alert-warning alerta-compacta">
              <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> <strong>Filas sin carga de stock por existencias o historial previo: {r.resumen.stockOmitido}.</strong>{' '}
              Los demás cambios se aplicarán. Para reponer unidades usa <strong>Nueva compra</strong>.
            </div>
          )}
          {nuevos.length > 0 && (
            <div className="alert alert-info alerta-compacta">
              <i className="ace-icon fa fa-plus-circle" aria-hidden="true" /> Se crearán en los catálogos: {nuevos.join(' · ')}
            </div>
          )}
          {r.resumen.error > 0 && (
            <div className="alert alert-warning alerta-compacta">
              <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> Las filas con error no se importan. Corrígelas en el Excel y vuelve a subirlo, o importa solo las válidas.
            </div>
          )}
          <div className="table-responsive importar-tabla">
            <table className="table table-condensed table-striped">
              <thead>
                <tr><th>Fila</th><th>Código</th><th>Producto</th><th className="text-center">Acción</th><th>Detalle</th></tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.fila} className={f.accion === 'error' ? 'danger' : undefined}>
                    <td className="text-muted">{f.fila}</td>
                    <td className="codigo-barras">{f.codigo || '—'}</td>
                    <td>{f.descripcion || <span className="text-muted">—</span>}</td>
                    <td className="text-center"><span className={`label label-sm ${ETIQUETA[f.accion].clase}`}>{ETIQUETA[f.accion].texto}</span></td>
                    <td className="importar-detalle">
                      {f.errores.map((e) => <div key={e} className="red"><i className="ace-icon fa fa-times-circle" aria-hidden="true" /> {e}</div>)}
                      {f.cambios.length > 0 && <div><i className="ace-icon fa fa-pencil blue" aria-hidden="true" /> {f.cambios.join(' · ')}</div>}
                      {f.stock && (
                        <div className="green">
                          <i className="ace-icon fa fa-cubes" aria-hidden="true" /> Stock: {f.stock.cantidad} unid. · costo Bs {f.stock.costo}
                        </div>
                      )}
                      {f.avisos.map((a) => <div key={a} className="orange"><i className="ace-icon fa fa-info-circle" aria-hidden="true" /> {a}</div>)}
                    </td>
                  </tr>
                ))}
                {!filas.length && <tr><td colSpan={5} className="text-center text-muted">No hay filas en este grupo.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
