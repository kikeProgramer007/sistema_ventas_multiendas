import { HttpException, HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ES_PUBLICO } from '../auth/auth.decorators.js';
import { SIN_LICENCIA } from '../../sistema/licencias/licencia.decorators.js';
import { LicenciaService } from '../../sistema/licencias/licencia.service.js';

/**
 * Guard global: si terminó la prueba y el sistema no está activado, solo funcionan
 * las rutas públicas y las marcadas con @SinLicencia() (sesión, activar, respaldos).
 * Los datos nunca se borran: al activar, todo vuelve a funcionar igual.
 */
@Injectable()
export class LicenciaGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly licencia: LicenciaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, targets)) return true;
    if (this.reflector.getAllAndOverride<boolean>(SIN_LICENCIA, targets)) return true;
    if (!(await this.licencia.bloqueado())) return true;
    throw new HttpException(
      { message: 'Terminó el período de prueba. Activa el sistema para seguir usándolo; tus datos están guardados.', codigo: 'LICENCIA_VENCIDA' },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
