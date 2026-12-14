import { httpArchivo } from '@/shared/api/http';

// Reproductor central de sonidos del sistema. Cualquier parte de la app llama
// reproducirSonido('error' | 'advertencia' | 'notificacion' | 'venta') y aquí se decide
// si suena, con qué archivo y a qué volumen según la configuración guardada.
export type EventoSonido = 'venta' | 'exito' | 'error' | 'notificacion' | 'advertencia';

export interface ConfiguracionSonidos {
  activos: boolean;
  /** 0 a 100 */
  volumen: number;
  eventos: Record<EventoSonido, number | null>;
}

export const EVENTOS_SONIDO: { evento: EventoSonido; nombre: string; corto: string; color: string; ayuda: string }[] = [
  { evento: 'venta', nombre: 'Registro de productos en ventas y compras', corto: 'Ventas', color: 'primary', ayuda: 'Al agregar un producto o servicio en la caja, o un producto en una compra' },
  { evento: 'exito', nombre: 'Registro o actualización exitosa', corto: 'Éxito', color: 'success', ayuda: 'Al guardar, actualizar o eliminar un registro' },
  { evento: 'error', nombre: 'Alertas de error', corto: 'Error', color: 'danger', ayuda: 'Cuando algo no se pudo hacer' },
  { evento: 'notificacion', nombre: 'Notificaciones y recordatorios', corto: 'Notificación', color: 'info', ayuda: 'Solo notificaciones de la campana, recordatorios y ventas de otras cajas' },
  { evento: 'advertencia', nombre: 'Alertas de advertencia', corto: 'Advertencia', color: 'warning', ayuda: 'Confirmaciones y avisos que piden atención' },
];

let configuracion: ConfiguracionSonidos | null = null;
const urls = new Map<number, Promise<string>>();

// Si suenan varios eventos casi a la vez (ej: agregar un producto y su aviso "por vencer"),
// se escucha solo el más importante.
const PRIORIDAD: Record<EventoSonido, number> = { notificacion: 1, exito: 1, venta: 2, advertencia: 3, error: 4 };
let ultimo = { prioridad: 0, momento: -Infinity };

/** La carga el componente SonidosDelSistema al iniciar sesión y cada vez que cambia. */
export function aplicarConfiguracionSonidos(nueva: ConfiguracionSonidos | null) {
  configuracion = nueva;
  // Se precargan los archivos asignados para que el primer sonido no llegue tarde.
  if (nueva?.activos) for (const id of Object.values(nueva.eventos)) if (id) void urlDe(id).catch(() => undefined);
}

/** Toca el sonido del evento, si los sonidos están activos y el evento tiene uno asignado. Nunca falla. */
export function reproducirSonido(evento: EventoSonido) {
  const c = configuracion;
  const id = c?.eventos[evento];
  if (!c?.activos || !id || c.volumen <= 0) return;
  const ahora = performance.now();
  if (ahora - ultimo.momento < 300 && PRIORIDAD[evento] <= ultimo.prioridad) return;
  ultimo = { prioridad: PRIORIDAD[evento], momento: ahora };
  void reproducirArchivo(id, c.volumen).catch(() => undefined); // sin permiso de audio o sin red: silencio
}

/** Toca un sonido concreto (vista previa en Configuración). Falla si el archivo no se puede reproducir. */
export async function reproducirArchivo(id: number, volumen: number): Promise<void> {
  const audio = new Audio(await urlDe(id));
  audio.volume = Math.max(0, Math.min(1, volumen / 100));
  await audio.play();
}

/** Libera un sonido eliminado. */
export function olvidarSonido(id: number) {
  const url = urls.get(id);
  urls.delete(id);
  void url?.then((u) => URL.revokeObjectURL(u)).catch(() => undefined);
}

// El audio pide sesión, así que se descarga con el token y se reproduce desde memoria.
function urlDe(id: number): Promise<string> {
  let url = urls.get(id);
  if (!url) {
    url = httpArchivo(`/sonidos/${id}/audio`).then((archivo) => URL.createObjectURL(archivo));
    url.catch(() => urls.delete(id)); // si falla, se reintenta la próxima vez
    urls.set(id, url);
  }
  return url;
}
