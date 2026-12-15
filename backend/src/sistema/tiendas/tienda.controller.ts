import { Body, Controller, Get, Post, Put, Req, ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
import { Publico, RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { TiendaService } from './tienda.service.js';
import { SoloLocal, modalidad } from '../modalidad/modalidad.js';
import { registro, opciones, type RegistroTienda, type OpcionesTienda } from './tienda.schemas.js';
@Controller('tienda')
export class TiendaController {
  constructor(private readonly servicio: TiendaService) {}
  @Publico()
  @Get()
  async estado() {
    return { ...(await this.servicio.estado()), modalidad: modalidad() };
  }
  // En la nube la tienda la crea el panel de cuentas (script de alta), no el navegador.
  @SoloLocal()
  @Publico()
  @Post()
  async registrar(@Req() req: Request, @Body({ schema: registro }) d: RegistroTienda) {
    if (
      req.headers['x-forwarded-for'] ||
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ||
      (req.headers.origin && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.origin))
    )
      throw new ForbiddenException('Completa el registro desde localhost en la PC principal.');
    return this.servicio.registrar(d);
  }
  @RequierePermiso('configuracion')
  @Put()
  guardar(@Body({ schema: opciones }) d: OpcionesTienda, @UsuarioActual() usuario: UsuarioSesion) {
    return this.servicio.guardar(d, usuario);
  }
}
