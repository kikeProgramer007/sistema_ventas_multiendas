import { useRef, useState } from 'react';
import { ApiError } from '@/shared/api/http';
import { avisar, notificar } from '@/shared/utils/notificar';
import { EVENTOS_SONIDO, reproducirArchivo, type ConfiguracionSonidos, type EventoSonido } from '@/shared/utils/sonidos';
import { Widget } from '@/shared/components/Widget';
import { Interruptor } from '@/shared/components/Interruptor';
import { BotonesFila, BotonIcono } from '@/shared/components/BotonesFila';
import { AlertaError } from '@/shared/components/AlertaError';
import { LineasEsqueleto } from '@/shared/components/Cargando';
import type { Sonido } from './api';
import { useConfiguracionSonidos, useEliminarSonido, useGuardarConfiguracionSonidos, useSonidos, useSubirSonido } from './hooks';

const MAXIMO_BYTES = 2 * 1024 * 1024;
const EXTENSIONES = /\.(mp3|wav)$/i;
const NOMBRE_EVENTO = Object.fromEntries(EVENTOS_SONIDO.map((e) => [e.evento, e.nombre])) as Record<EventoSonido, string>;
const tamano = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const formato = (tipo: string) => (tipo === 'audio/wav' ? 'WAV' : 'MP3');
const iguales = (a: ConfiguracionSonidos, b: ConfiguracionSonidos) => JSON.stringify(a) === JSON.stringify(b);

// Configuración → Sonidos del sistema: activar, volumen, sonido de cada evento y biblioteca de audios.
export function SonidosWidget() {
  const config = useConfiguracionSonidos();
  const sonidos = useSonidos();
  const guardar = useGuardarConfiguracionSonidos();

  // Cambios sin guardar. Si no hay, se muestra lo guardado (y se actualiza solo si otra PC lo cambia).
  const [borrador, setBorrador] = useState<ConfiguracionSonidos | null>(null);
  const form = borrador ?? config.data;
  const cambiado = !!borrador && !!config.data && !iguales(borrador, config.data);
  const cambiar = (parcial: Partial<ConfiguracionSonidos>) => form && setBorrador({ ...form, ...parcial });

  const escuchar = async (id: number | null | undefined) => {
    if (!id) return notificar.aviso('Ese evento no tiene sonido asignado');
    try {
      await reproducirArchivo(id, form?.volumen ?? 70);
    } catch (e) {
      notificar.error(e instanceof ApiError ? e : 'No se pudo reproducir el sonido. Revisa que el navegador tenga el audio permitido.');
    }
  };

  const enviar = async () => {
    if (!form) return;
    try {
      await guardar.mutateAsync(form);
      setBorrador(null);
      notificar.exito('Sonidos del sistema guardados');
    } catch (e) {
      notificar.error(e);
    }
  };

  if (config.isError) return <AlertaError error={config.error} titulo="No se pudo cargar la configuración de sonidos" onReintentar={() => void config.refetch()} />;

  return (
    <Widget titulo="Sonidos del sistema" icono="volume-up" cargando={guardar.isPending}>
      <div className="row sonidos-sistema padding-form">
        <div className="col-md-6">
          {!form ? (
            <LineasEsqueleto lineas={6} />
          ) : (
            <>
              <div className="form-group form-group-sm">
                <Interruptor
                  id="sonidos-activos"
                  etiqueta={form.activos ? 'Sonidos activados' : 'Sonidos desactivados'}
                  checked={form.activos}
                  onChange={(e) => cambiar({ activos: e.target.checked })}
                />
              </div>

              <div className="form-group form-group-sm">
                <label htmlFor="sonidos-volumen">Volumen</label>
                <div className="control-volumen">
                  <i className="ace-icon fa fa-volume-down" aria-hidden="true" />
                  <input
                    id="sonidos-volumen"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={form.volumen}
                    disabled={!form.activos}
                    onChange={(e) => cambiar({ volumen: Number(e.target.value) })}
                  />
                  <i className="ace-icon fa fa-volume-up" aria-hidden="true" />
                  <strong className="valor-volumen">{form.volumen}%</strong>
                  <button
                    type="button"
                    className="btn btn-minier btn-white btn-primary"
                    disabled={!form.activos}
                    onClick={() => void escuchar(form.eventos.notificacion ?? Object.values(form.eventos).find(Boolean))}
                  >
                    <i className="ace-icon fa fa-play" aria-hidden="true" /> Vista previa
                  </button>
                </div>
              </div>

              <table className="table table-condensed tabla-eventos-sonido">
                <thead>
                  <tr>
                    <th>Evento</th>
                    <th>Sonido</th>
                    <th className="col-acciones" />
                  </tr>
                </thead>
                <tbody>
                  {EVENTOS_SONIDO.map(({ evento, nombre, ayuda }) => (
                    <tr key={evento}>
                      <td>
                        <label htmlFor={`sonido-${evento}`} className="producto-nombre">
                          {nombre}
                        </label>
                        <small className="producto-sub">{ayuda}</small>
                      </td>
                      <td>
                        <select
                          id={`sonido-${evento}`}
                          className="form-control input-sm"
                          value={form.eventos[evento] ?? ''}
                          disabled={!form.activos}
                          onChange={(e) => cambiar({ eventos: { ...form.eventos, [evento]: e.target.value ? Number(e.target.value) : null } })}
                        >
                          <option value="">— Sin sonido —</option>
                          {sonidos.data?.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.nombre}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="col-acciones">
                        <BotonesFila nombre={nombre}>
                          <BotonIcono icono="play-circle" titulo="Escuchar" etiqueta={`Escuchar ${nombre}`} onClick={() => void escuchar(form.eventos[evento])} deshabilitado={!form.activos || !form.eventos[evento]} />
                        </BotonesFila>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="form-actions-bar">
                <button type="button" className="btn btn-sm btn-primary" disabled={!cambiado || guardar.isPending} onClick={() => void enviar()}>
                  <i className={`ace-icon fa ${guardar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Guardar cambios
                </button>
                {cambiado && (
                  <button type="button" className="btn btn-sm btn-default" onClick={() => setBorrador(null)}>
                    Descartar
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className="col-md-6">
          <BibliotecaSonidos sonidos={sonidos.data} cargando={sonidos.isLoading} error={sonidos.error} form={form} onEscuchar={(id) => void escuchar(id)} />
        </div>
      </div>
    </Widget>
  );
}

interface PropsBiblioteca {
  sonidos?: Sonido[];
  cargando: boolean;
  error: unknown;
  form?: ConfiguracionSonidos;
  onEscuchar: (id: number) => void;
}

// Sonidos disponibles: subir MP3/WAV, escuchar y eliminar (si no están asignados).
function BibliotecaSonidos({ sonidos, cargando, error, form, onEscuchar }: PropsBiblioteca) {
  const subir = useSubirSonido();
  const eliminar = useEliminarSonido();
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [nombre, setNombre] = useState('');

  const elegir = (elegido: File | undefined) => {
    if (!elegido) return;
    if (!EXTENSIONES.test(elegido.name)) return notificar.error('Solo se aceptan archivos MP3 o WAV');
    if (elegido.size > MAXIMO_BYTES) return notificar.error(`El archivo pesa ${tamano(elegido.size)}. El máximo es 2 MB: usa un sonido corto.`);
    const sugerido = (f: File | null) => (f ? f.name.replace(EXTENSIONES, '').slice(0, 60) : '');
    // Si el nombre era el sugerido por el archivo anterior (o estaba vacío), se cambia por el del nuevo.
    if (!nombre.trim() || nombre === sugerido(archivo)) setNombre(sugerido(elegido));
    setArchivo(elegido);
  };

  const enviar = async () => {
    if (!archivo) return notificar.error('Elige un archivo MP3 o WAV');
    if (!nombre.trim()) return notificar.error('Escribe un nombre para el sonido');
    try {
      const nuevo = await subir.mutateAsync({ nombre: nombre.trim(), archivo });
      notificar.exito(`Sonido "${nuevo.nombre}" agregado. Ya puedes asignarlo a un evento.`);
      setArchivo(null);
      setNombre('');
      if (entrada.current) entrada.current.value = '';
    } catch (e) {
      notificar.error(e);
    }
  };

  const borrar = async (s: Sonido) => {
    // Asignado en lo guardado o elegido en el formulario sin guardar.
    const enUso = EVENTOS_SONIDO.filter(({ evento }) => s.eventos.includes(evento) || form?.eventos[evento] === s.id).map(({ evento }) => evento);
    if (enUso.length) {
      const lista = enUso.map((e) => `"${NOMBRE_EVENTO[e]}"`).join(', ');
      return avisar(
        'No se puede eliminar',
        `"${s.nombre}" está asignado ${enUso.length === 1 ? 'al evento' : 'a los eventos'} ${lista}. ` +
          `Elige otro sonido para ${enUso.length === 1 ? 'ese evento' : 'esos eventos'}, guarda los cambios y vuelve a intentarlo.`,
      );
    }
    if (!(await notificar.confirmar(`¿Eliminar "${s.nombre}"?`, 'El archivo de audio se borrará y no se puede recuperar.', 'Sí, eliminar'))) return;
    try {
      await eliminar.mutateAsync(s.id);
      notificar.exito(`Sonido "${s.nombre}" eliminado`);
    } catch (e) {
      // Otra PC lo asignó mientras tanto: el backend explica a qué evento.
      if (e instanceof ApiError && e.codigo === 'SONIDO_EN_USO') await avisar('No se puede eliminar', e.message);
      else notificar.error(e);
    }
  };

  return (
    <>
      <label htmlFor="sonido-nombre">Agregar sonido (MP3 o WAV, máx. 2 MB)</label>
      <div className="subir-sonido">
        <input
          ref={entrada}
          id="sonido-archivo"
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          className="hidden"
          onChange={(e) => elegir(e.target.files?.[0])}
        />
        <div className="input-group input-group-sm">
          <span className="input-group-btn">
            <button type="button" className="btn btn-white btn-default" onClick={() => entrada.current?.click()}>
              <i className="ace-icon fa fa-folder-open-o" aria-hidden="true" /> {archivo ? 'Cambiar' : 'Elegir archivo'}
            </button>
          </span>
          <input
            id="sonido-nombre"
            className="form-control"
            maxLength={60}
            placeholder={archivo ? 'Nombre del sonido' : 'Primero elige un archivo'}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
          <span className="input-group-btn">
            <button type="button" className="btn btn-primary" disabled={!archivo || subir.isPending} onClick={() => void enviar()}>
              <i className={`ace-icon fa ${subir.isPending ? 'fa-spinner fa-spin' : 'fa-upload'}`} aria-hidden="true" /> Subir
            </button>
          </span>
        </div>
        {archivo && (
          <small className="text-muted">
            {archivo.name} · {tamano(archivo.size)}
          </small>
        )}
      </div>

      <h5 className="titulo-biblioteca">Sonidos disponibles</h5>
      {error != null && <AlertaError error={error} compacta />}
      {cargando ? (
        <LineasEsqueleto lineas={4} />
      ) : !sonidos?.length ? (
        <p className="text-muted">Todavía no hay sonidos. Sube un MP3 o WAV.</p>
      ) : (
        <div className="tabla-scroll lista-sonidos">
          <table className="table table-condensed table-striped">
            <tbody>
              {sonidos.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong className="producto-nombre">{s.nombre}</strong>
                    <small className="producto-sub">
                      {formato(s.tipo)} · {tamano(s.tamano)}
                      {s.predeterminado && ' · Predeterminado'}
                    </small>
                  </td>
                  <td>
                    {s.eventos.length ? (
                      EVENTOS_SONIDO.filter((e) => s.eventos.includes(e.evento)).map((e) => (
                        <span key={e.evento} className={`label label-${e.color} etiqueta-evento`} title={e.nombre}>
                          {e.corto}
                        </span>
                      ))
                    ) : (
                      <span className="text-muted">Sin asignar</span>
                    )}
                  </td>
                  <td className="col-acciones">
                    <BotonesFila nombre={s.nombre} onEliminar={() => void borrar(s)} deshabilitado={eliminar.isPending}>
                      <BotonIcono icono="play-circle" titulo="Escuchar" etiqueta={`Escuchar ${s.nombre}`} onClick={() => onEscuchar(s.id)} />
                    </BotonesFila>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
