import { SetMetadata } from '@nestjs/common';

export const SIN_LICENCIA = 'sinLicencia';

/**
 * La ruta funciona aunque el período de prueba haya terminado
 * (iniciar sesión, activar, descargar respaldos…). Las rutas @Publico() también.
 */
export const SinLicencia = () => SetMetadata(SIN_LICENCIA, true);
