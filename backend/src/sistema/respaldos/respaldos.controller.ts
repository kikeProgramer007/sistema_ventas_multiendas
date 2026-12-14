import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequierePermiso } from '../../core/auth/auth.decorators.js';
import { SinLicencia } from '../licencias/licencia.decorators.js';
import { RespaldosService } from './respaldos.service.js';

// /api/respaldos  (permiso: configuracion)
@ApiTags('respaldos')
@ApiBearerAuth()
@RequierePermiso('configuracion')
@SinLicencia() // los datos del cliente siempre se pueden respaldar y descargar
@Controller('respaldos')
export class RespaldosController {
  constructor(private readonly respaldos: RespaldosService) {}

  @Get()
  listar() {
    return this.respaldos.listar();
  }

  // POST /api/respaldos -> "Respaldar ahora"
  @Post()
  crear() {
    return this.respaldos.crear();
  }

  // GET /api/respaldos/farmacia_2026-11-29_093000.db -> descarga
  @Get(':nombre')
  descargar(@Param('nombre') nombre: string, @Res() res: Response) {
    res.download(this.respaldos.ruta(nombre), nombre);
  }
}
