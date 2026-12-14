// Eventos del sistema que pueden tener un sonido.
export const EVENTOS_SONIDO = ['venta', 'exito', 'error', 'notificacion', 'advertencia'] as const;
export type EventoSonido = (typeof EVENTOS_SONIDO)[number];

export const NOMBRE_EVENTO: Record<EventoSonido, string> = {
  venta: 'Registro de productos o servicios en ventas',
  exito: 'Registro o actualización exitosa',
  error: 'Alertas de error',
  notificacion: 'Notificaciones y recordatorios',
  advertencia: 'Alertas de advertencia',
};

/** Columna de ConfiguracionSonidos que guarda el sonido de cada evento. */
export const CAMPO_EVENTO = {
  venta: 'ventaId',
  exito: 'exitoId',
  error: 'errorId',
  notificacion: 'notificacionId',
  advertencia: 'advertenciaId',
} as const satisfies Record<EventoSonido, string>;

/** Formatos aceptados y tamaño máximo de cada archivo. */
export const TIPOS_AUDIO = { mp3: 'audio/mpeg', wav: 'audio/wav' } as const;
export const MAXIMO_BYTES = 2 * 1024 * 1024;
