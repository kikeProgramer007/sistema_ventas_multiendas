import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequierePermiso } from '../../core/auth/auth.decorators.js';
import { SinLicencia } from '../licencias/licencia.decorators.js';
import { SoloLocal } from '../modalidad/modalidad.js';
import { ActualizacionesService } from './actualizaciones.service.js';

// /api/sistema/version — versión instalada y si hay una nueva en el servicio de Bitsys.
@ApiTags('actualizaciones')
@ApiBearerAuth()
@SinLicencia()
// En la nube las actualizaciones las aplica Bitsys: este aviso solo existe en la versión instalada.
@SoloLocal()
@Controller('sistema/version')
export class ActualizacionesController {
  constructor(private readonly actualizaciones: ActualizacionesService) {}

  // GET /api/sistema/version -> { actual, nueva, revisadoEn } (cualquier usuario con sesión)
  // Las pantallas la consultan seguido: si "actual" cambió, el servidor se actualizó y hay que recargar.
  @Get()
  estado() {
    return this.actualizaciones.estado();
  }

  // POST /api/sistema/version/revisar -> consulta ahora ("Buscar actualizaciones")
  @RequierePermiso('configuracion')
  @Post('revisar')
  @HttpCode(200)
  revisar() {
    return this.actualizaciones.revisar();
  }
}
