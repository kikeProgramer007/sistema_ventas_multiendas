import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequierePermiso } from '../../core/auth/auth.decorators.js';
import { SinLicencia } from './licencia.decorators.js';
import { SoloLocal } from '../modalidad/modalidad.js';
import { LicenciaService } from './licencia.service.js';
import { activarManualSchema, activarSchema, type ActivarDto, type ActivarManualDto } from './licencia.schemas.js';

// /api/licencia — estado y activación. Funciona aunque haya terminado la prueba.
@ApiTags('licencia')
@ApiBearerAuth()
@SinLicencia()
@Controller('licencia')
export class LicenciaController {
  constructor(private readonly licencia: LicenciaService) {}

  // GET /api/licencia -> { estado, diasRestantes, empresa, equipo, ... } (cualquier usuario con sesión)
  @Get()
  estado() {
    return this.licencia.estado();
  }

  // POST /api/licencia/activar { serial } -> se activa con el servidor de licencias de Bitsys (una sola vez)
  @SoloLocal()
  @RequierePermiso('configuracion')
  @Post('activar')
  @HttpCode(200)
  activar(@Body({ schema: activarSchema }) dto: ActivarDto) {
    return this.licencia.activar(dto.serial);
  }

  // POST /api/licencia/activar-manual { codigo } -> código que Bitsys genera con el código de equipo
  @SoloLocal()
  @RequierePermiso('configuracion')
  @Post('activar-manual')
  @HttpCode(200)
  activarManual(@Body({ schema: activarManualSchema }) dto: ActivarManualDto) {
    return this.licencia.activarManual(dto.codigo);
  }
}
