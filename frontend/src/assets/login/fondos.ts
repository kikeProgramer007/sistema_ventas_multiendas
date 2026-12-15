import farmacia from './farmacia.jpg';
import repuestos from './repuestos.jpg';
import type { Perfil } from '@/shared/types/tienda';

/** Imagen del panel izquierdo del ingreso, según el rubro de la tienda. */
export const fondosLogin: Record<Perfil['rubro'], string> = {
  FARMACIA: farmacia,
  REPUESTOS: repuestos,
};

export function fondoLogin(rubro: Perfil['rubro']) {
  return fondosLogin[rubro] ?? fondosLogin.FARMACIA;
}
