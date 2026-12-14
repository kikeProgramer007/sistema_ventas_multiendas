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
export async function cargarPerfil() {
  const respuesta = await http<{ perfil: Perfil | null; predeterminados: Omit<Perfil, 'rubro'> }>('/tienda');
  if (!respuesta.perfil) return false;
  predeterminados = respuesta.predeterminados;
  perfil = respuesta.perfil;
  return true;
}
export function esRepuestos() {
  return perfil.rubro === 'REPUESTOS';
}
