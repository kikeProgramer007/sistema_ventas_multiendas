/**
 * Íconos para los servicios: FontAwesome 4.5 del template Ace, solo los de salud.
 * Misma lista que el backend (backend/src/servicios/iconos-servicio.ts).
 */
export const ICONOS_SERVICIO = [
  { valor: 'medkit', texto: 'Botiquín / curación' },
  { valor: 'plus-square', texto: 'Cruz médica' },
  { valor: 'stethoscope', texto: 'Estetoscopio / consulta' },
  { valor: 'user-md', texto: 'Médico' },
  { valor: 'heartbeat', texto: 'Presión / latidos' },
  { valor: 'heart-o', texto: 'Corazón' },
  { valor: 'eyedropper', texto: 'Inyectable / gotero' },
  { valor: 'tint', texto: 'Suero / gota' },
  { valor: 'flask', texto: 'Laboratorio' },
  { valor: 'scissors', texto: 'Retiro de puntos / uña' },
  { valor: 'file-text-o', texto: 'Certificado / receta' },
  { valor: 'certificate', texto: 'Sello' },
  { valor: 'cloud', texto: 'Nebulización' },
  { valor: 'eye', texto: 'Ojos' },
  { valor: 'female', texto: 'Mujer / implante' },
  { valor: 'child', texto: 'Niños' },
  { valor: 'wheelchair', texto: 'Silla de ruedas' },
  { valor: 'bed', texto: 'Reposo' },
  { valor: 'ambulance', texto: 'Ambulancia' },
  { valor: 'hospital-o', texto: 'Hospital' },
  { valor: 'hand-paper-o', texto: 'Mano / lavado' },
  { valor: 'balance-scale', texto: 'Peso y talla' },
  { valor: 'leaf', texto: 'Natural' },
] as const;

export type IconoServicio = (typeof ICONOS_SERVICIO)[number]['valor'];
export const ICONO_PREDETERMINADO: IconoServicio = 'medkit';
