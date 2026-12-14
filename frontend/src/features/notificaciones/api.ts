import { http } from '@/shared/api/http';

export type CategoriaNotificacion = 'recordatorio' | 'aviso' | 'venta' | 'compra' | 'gasto' | 'stock' | 'caja';

export interface Notificacion {
  id: number;
  categoria: CategoriaNotificacion;
  titulo: string;
  mensaje: string;
  enlace: string | null;
  fechaAviso: string;
  paraTodos: boolean;
  creadoPor: { id: number; nombre: string } | null;
  sistema: boolean;
  leida: boolean;
  puedeEliminar: boolean;
}

export interface ListaNotificaciones {
  datos: Notificacion[];
  total: number;
  noLeidas: number;
  pagina: number;
  porPagina: number;
  paginas: number;
}

export interface NuevaNotificacion {
  titulo: string;
  mensaje: string;
  /** ISO con zona horaria; null = avisar ahora */
  fechaAviso: string | null;
  paraTodos: boolean;
}

export type EstadoLista = 'todas' | 'no_leidas';

export const notificacionesApi = {
  listar: (estado: EstadoLista, pagina: number, porPagina: number) =>
    http<ListaNotificaciones>('/notificaciones', { query: { estado, pagina, porPagina } }),
  programadas: () => http<Notificacion[]>('/notificaciones/programadas'),
  crear: (datos: NuevaNotificacion) => http<Notificacion>('/notificaciones', { method: 'POST', body: datos }),
  marcarLeida: (id: number) => http<{ id: number }>(`/notificaciones/${id}/leida`, { method: 'POST' }),
  marcarTodas: () => http<{ marcadas: number }>('/notificaciones/leidas', { method: 'POST' }),
  eliminar: (id: number) => http<{ id: number }>(`/notificaciones/${id}`, { method: 'DELETE' }),
};
