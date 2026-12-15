import { Injectable, NotFoundException, UseGuards, applyDecorators } from '@nestjs/common';

/**
 * Modalidad de la instalación (variable de entorno MODO):
 * - `local` (por defecto): pago único, instalado en la PC del negocio, con red local,
 *   instalador de colaboradores y actualizaciones que instala el cliente.
 * - `nube`: una instancia por cliente en el servidor de Bitsys, con suscripción. El alta la hace
 *   el panel de cuentas y las actualizaciones las aplica Bitsys.
 *
 * Las reglas de negocio (ventas, inventario, rubros) NO dependen de la modalidad. Solo cambian
 * la instalación, el acceso en red y cómo se controla el pago (ver sistema/licencias).
 */
export type Modalidad = 'local' | 'nube';

export function modalidad(): Modalidad {
  const valor = (process.env.MODO ?? 'local').trim().toLowerCase();
  if (valor !== 'local' && valor !== 'nube') throw new Error(`MODO no válido: "${valor}". Usa "local" o "nube".`);
  return valor;
}

export const esNube = () => modalidad() === 'nube';

@Injectable()
class SoloLocalGuard {
  canActivate() {
    // En la nube la ruta no existe (no se revela que la hay en la versión instalada).
    if (esNube()) throw new NotFoundException();
    return true;
  }
}

/** La ruta solo existe en la versión instalada (red local, registro desde la PC, activación por serial…). */
export const SoloLocal = () => applyDecorators(UseGuards(SoloLocalGuard));
