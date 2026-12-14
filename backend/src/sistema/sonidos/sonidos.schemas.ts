import { z } from 'zod';

const sonidoId = z.number({ error: 'Sonido no válido' }).int('Sonido no válido').min(1, 'Sonido no válido').nullable();

// PUT /api/sonidos/configuracion
export const configuracionSonidosSchema = z.object({
  activos: z.boolean({ error: 'Indica si los sonidos están activos' }),
  volumen: z.number({ error: 'Volumen no válido' }).int('Volumen no válido').min(0, 'Mínimo 0').max(100, 'Máximo 100'),
  eventos: z.object({
    venta: sonidoId,
    exito: sonidoId,
    error: sonidoId,
    notificacion: sonidoId,
    advertencia: sonidoId,
  }),
});
export type ConfiguracionSonidosDto = z.infer<typeof configuracionSonidosSchema>;

// POST /api/sonidos?nombre=Caja registradora   (cuerpo: el archivo tal cual)
export const subirSonidoSchema = z.object({
  nombre: z.string({ error: 'Escribe un nombre para el sonido' }).trim().min(1, 'Escribe un nombre para el sonido').max(60, 'Máximo 60 caracteres'),
});
export type SubirSonidoDto = z.infer<typeof subirSonidoSchema>;
