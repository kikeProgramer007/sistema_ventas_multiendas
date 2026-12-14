/**
 * Íconos para los servicios (FontAwesome 4.5 del template Ace, solo los de salud).
 * El frontend tiene la misma lista con su nombre para mostrar (features/servicios/iconos.ts).
 */
export const ICONOS_SERVICIO = [
  'medkit', 'plus-square', 'stethoscope', 'user-md', 'heartbeat', 'heart-o', 'eyedropper', 'tint',
  'flask', 'scissors', 'file-text-o', 'certificate', 'cloud', 'eye', 'female', 'child',
  'wheelchair', 'bed', 'ambulance', 'hospital-o', 'hand-paper-o', 'balance-scale', 'leaf',
] as const;
export type IconoServicio = (typeof ICONOS_SERVICIO)[number];
export const ICONO_PREDETERMINADO: IconoServicio = 'medkit';
