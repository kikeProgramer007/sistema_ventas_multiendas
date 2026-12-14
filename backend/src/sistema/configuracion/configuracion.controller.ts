import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Put, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Publico, RequierePermiso } from '../../core/auth/auth.decorators.js';
import { SinLicencia } from '../licencias/licencia.decorators.js';
import { ConfiguracionService } from './configuracion.service.js';
import { configuracionSchema, type ConfiguracionDto } from './configuracion.schemas.js';

// /api/configuracion
// Leer: cualquier usuario con sesión (el nombre de la farmacia se muestra en el sistema).
// Nombre y logo: públicos (se muestran en la pantalla de ingreso).
// Guardar, subir o quitar el logo: permiso "configuracion".
@ApiTags('configuracion')
@ApiBearerAuth()
@Controller('configuracion')
export class ConfiguracionController {
  constructor(private readonly configuracion: ConfiguracionService) {}

  @SinLicencia() // la barra superior muestra el nombre aunque haya terminado la prueba
  @Get()
  obtener() {
    return this.configuracion.obtener();
  }

  @RequierePermiso('configuracion')
  @Put()
  guardar(@Body({ schema: configuracionSchema }) dto: ConfiguracionDto) {
    return this.configuracion.guardar(dto);
  }

  // GET /api/configuracion/marca -> { nombre, logo } (pantalla de ingreso, sin sesión)
  @Publico()
  @Get('marca')
  marca() {
    return this.configuracion.marca();
  }

  // GET /api/configuracion/logo?v=3 -> la imagen (la URL cambia con cada logo nuevo, se guarda en caché)
  @Publico()
  @Get('logo')
  async verLogo(@Res() res: Response) {
    const { tipo, datos } = await this.configuracion.archivoLogo();
    res.set({ 'Content-Type': tipo, 'Content-Length': String(datos.length), 'Cache-Control': 'public, max-age=31536000, immutable' });
    res.send(datos);
  }

  // PUT /api/configuracion/logo   Content-Type: application/octet-stream, cuerpo = la imagen
  @RequierePermiso('configuracion')
  @Put('logo')
  guardarLogo(@Req() req: Request) {
    return this.configuracion.guardarLogo(req.body);
  }

  @RequierePermiso('configuracion')
  @Delete('logo')
  quitarLogo() {
    return this.configuracion.quitarLogo();
  }
}
