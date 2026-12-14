export const EMPAQUES = [
  { valor: 'TIRA', nombre: 'Tira' },
  { valor: 'BLISTER', nombre: 'Blíster' },
  { valor: 'FRASCO', nombre: 'Frasco' },
  { valor: 'SOBRE', nombre: 'Sobre' },
  { valor: 'PAQUETE', nombre: 'Paquete' },
  { valor: 'PAR', nombre: 'Par' },
] as const;

export type Empaque = (typeof EMPAQUES)[number]['valor'];

/** "Frasco" (o "Empaque" si no se reconoce). */
export function nombreEmpaque(empaque: string): string {
  return EMPAQUES.find((e) => e.valor === empaque)?.nombre ?? 'Empaque';
}
