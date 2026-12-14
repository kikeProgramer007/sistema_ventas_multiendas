import type { CategoriaNotificacion } from './api';

// Ícono y color de cada tipo (botones de color de Ace, como en el menú de notificaciones de la plantilla).
export const ESTILO_CATEGORIA: Record<CategoriaNotificacion, { icono: string; color: string; nombre: string }> = {
  recordatorio: { icono: 'clock-o', color: 'purple', nombre: 'Recordatorio' },
  aviso: { icono: 'bullhorn', color: 'primary', nombre: 'Aviso' },
  venta: { icono: 'shopping-cart', color: 'danger', nombre: 'Ventas' },
  compra: { icono: 'truck', color: 'warning', nombre: 'Compras' },
  gasto: { icono: 'credit-card', color: 'danger', nombre: 'Gastos' },
  stock: { icono: 'cubes', color: 'pink', nombre: 'Inventario' },
  caja: { icono: 'calculator', color: 'success', nombre: 'Caja' },
};

export const estiloDe = (categoria: string) => ESTILO_CATEGORIA[categoria as CategoriaNotificacion] ?? ESTILO_CATEGORIA.aviso;

/** "hace un momento", "hace 5 min", "hace 2 h", "ayer 18:40", "27/11 09:15". */
export function cuandoFue(iso: string, ahora = Date.now()): string {
  const fecha = new Date(iso);
  const minutos = Math.round((ahora - fecha.getTime()) / 60_000);
  if (minutos < 1) return 'hace un momento';
  if (minutos < 60) return `hace ${minutos} min`;
  if (minutos < 12 * 60) return `hace ${Math.round(minutos / 60)} h`;
  const hora = fecha.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
  const ayer = new Date(ahora - 86_400_000);
  if (fecha.toDateString() === new Date(ahora).toDateString()) return `hoy ${hora}`;
  if (fecha.toDateString() === ayer.toDateString()) return `ayer ${hora}`;
  return `${fecha.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit' })} ${hora}`;
}

export const fechaCompleta = (iso: string) => new Date(iso).toLocaleString('es-BO', { dateStyle: 'medium', timeStyle: 'short' });
