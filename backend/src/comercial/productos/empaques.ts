export const EMPAQUES = ['TIRA', 'BLISTER', 'FRASCO', 'SOBRE', 'PAQUETE', 'PAR'] as const;
export type Empaque = (typeof EMPAQUES)[number];

const NOMBRES: Record<Empaque, string> = {
  TIRA: 'tira',
  BLISTER: 'blíster',
  FRASCO: 'frasco',
  SOBRE: 'sobre',
  PAQUETE: 'paquete',
  PAR: 'par',
};

/** Nombre en minúscula para mostrar ("frasco"). Lo desconocido se muestra como "empaque". */
export function nombreEmpaque(empaque: string): string {
  return NOMBRES[empaque as Empaque] ?? 'empaque';
}

/** Acepta el código ("FRASCO") o el nombre escrito ("Frasco", "blister"). */
export function leerEmpaque(texto: string): Empaque | null {
  const limpio = texto.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  return (EMPAQUES as readonly string[]).includes(limpio) ? (limpio as Empaque) : null;
}
