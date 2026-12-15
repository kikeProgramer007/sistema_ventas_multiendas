import { http } from '@/shared/api/http';
import type { Perfil } from '@/shared/types/tienda';
export let predeterminados: Omit<Perfil, 'rubro'>;
export let perfil: Perfil = {
  vehiculos: false,
  sinStock: true,
  diasCotizacion: 7,
  rubro: 'FARMACIA',
  servicios: true,
  cotizaciones: false,
  vencimientos: true,
  empaques: true,
};
/** local = versión instalada (pago único) · nube = suscripción en el servidor de Bitsys. */
export let modalidad: 'local' | 'nube' = 'local';
export async function cargarPerfil() {
  const respuesta = await http<{ perfil: Perfil | null; predeterminados: Omit<Perfil, 'rubro'>; modalidad?: 'local' | 'nube' }>('/tienda');
  modalidad = respuesta.modalidad ?? 'local';
  if (!respuesta.perfil) return false;
  predeterminados = respuesta.predeterminados;
  perfil = respuesta.perfil;
  return true;
}
export function esRepuestos() {
  return perfil.rubro === 'REPUESTOS';
}
/** Ícono Font Awesome (sin "fa-") de un producto sin foto y de los totales de productos. */
export function iconoProducto() {
  return esRepuestos() ? 'cog' : 'medkit';
}
/** Lotes y vencimientos a la vista: en Repuestos solo si la tienda activó Vencimientos (los lotes siguen por dentro). */
export function muestraLotes() {
  return !esRepuestos() || perfil.vencimientos;
}
