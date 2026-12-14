import type { IconoServicio } from '../../comercial/servicios/iconos-servicio.js';

/** Servicios iniciales con su ícono (FontAwesome del template; lista en servicios/iconos-servicio.ts). */
export const SERVICIOS: { nombre: string; icono: IconoServicio }[] = [
  { nombre: 'Consulta', icono: 'stethoscope' },
  { nombre: 'Laboratorio', icono: 'flask' },
  { nombre: 'Inyectable', icono: 'eyedropper' },
  { nombre: 'Colocación de suero', icono: 'tint' },
  { nombre: 'Nebulización', icono: 'cloud' },
  { nombre: 'Curación', icono: 'medkit' },
  { nombre: 'Retiro de puntos', icono: 'scissors' },
  { nombre: 'Retiro de uña', icono: 'scissors' },
  { nombre: 'Colocación de implante', icono: 'female' },
  { nombre: 'Retiro de implante', icono: 'female' },
  { nombre: 'Toma de presión', icono: 'heartbeat' },
  { nombre: 'Certificado médico', icono: 'file-text-o' },
  { nombre: 'Lavado de oído', icono: 'hand-paper-o' },
];
