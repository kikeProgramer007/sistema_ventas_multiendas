import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http, httpArchivo } from '@/shared/api/http';
import { descargarArchivo } from '@/shared/utils/csv';
import { notificar } from '@/shared/utils/notificar';
import { Widget } from '@/shared/components/Widget';
import { AlertaError } from '@/shared/components/AlertaError';

interface Respaldo {
  nombre: string;
  tamano: number;
  fecha: string;
}

const clave = ['respaldos'] as const;
const tamano = (bytes: number) => (bytes > 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`);

// Copias de seguridad de la base: se hacen solas cada día; aquí se pueden crear y descargar (ej: a un USB).
export function RespaldosWidget() {
  const queryClient = useQueryClient();
  const { data: respaldos, isLoading, error } = useQuery({ queryKey: clave, queryFn: () => http<Respaldo[]>('/respaldos') });
  const crear = useMutation({
    mutationFn: () => http<Respaldo>('/respaldos', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: clave }),
  });

  const respaldarAhora = async () => {
    try {
      const r = await crear.mutateAsync();
      notificar.exito(`Respaldo creado (${tamano(r.tamano)})`);
    } catch (e) {
      notificar.error(e);
    }
  };

  const descargar = async (nombre: string) => {
    try {
      descargarArchivo(nombre, await httpArchivo(`/respaldos/${encodeURIComponent(nombre)}`));
    } catch (e) {
      notificar.error(e);
    }
  };

  return (
    <Widget titulo="Respaldos de la base de datos" icono="hdd-o" sinRelleno
      acciones={
        <button type="button" className="btn btn-sm btn-primary btn-accion" disabled={crear.isPending} onClick={() => void respaldarAhora()}>
          <i className={`ace-icon fa ${crear.isPending ? 'fa-spinner fa-spin' : 'fa-floppy-o'}`} aria-hidden="true" /> Respaldar ahora
        </button>
      }>
      <p className="nota-arqueo text-muted">
        Se crea uno automático cada día y se guardan los últimos 30. Descarga uno de vez en cuando a un USB o a la nube.
      </p>
      {error && <AlertaError error={error} compacta />}
      {isLoading ? (
        <p className="padding-8 text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…</p>
      ) : !respaldos?.length ? (
        <p className="padding-8 text-muted">Todavía no hay respaldos.</p>
      ) : (
        <div className="tabla-scroll lista-respaldos">
          <table className="table table-condensed table-striped">
            <tbody>
              {respaldos.map((r) => (
                <tr key={r.nombre}>
                  <td>
                    {new Date(r.fecha).toLocaleString('es-BO', { dateStyle: 'medium', timeStyle: 'short' })}
                    <small className="producto-sub">{tamano(r.tamano)}</small>
                  </td>
                  <td className="col-acciones">
                    <button type="button" className="btn btn-minier btn-white btn-primary" onClick={() => void descargar(r.nombre)}>
                      <i className="ace-icon fa fa-download" aria-hidden="true" /> Descargar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Widget>
  );
}
