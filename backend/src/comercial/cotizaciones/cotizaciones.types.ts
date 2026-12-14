import type { z } from 'zod';
import type { nueva, cambio, cobro } from './cotizaciones.schemas.js';
export type NuevaCotizacion = z.infer<typeof nueva>;
export type CambioEstado = z.infer<typeof cambio>;
export type CobroCotizacion = z.infer<typeof cobro>;
