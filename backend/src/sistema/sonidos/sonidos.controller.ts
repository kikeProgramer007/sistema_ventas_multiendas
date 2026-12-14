import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { RequierePermiso } from '../../core/auth/auth.decorators.js';
import { SonidosService } from './sonidos.service.js';
import { configuracionSonidosSchema, subirSonidoSchema, type ConfiguracionSonidosDto, type SubirSonidoDto } from './sonidos.schemas.js';

// /api/sonidos
// Escuchar (configuración y audio): cualquier usuario con sesión, para que suene en todas las cajas.
// Administrar (subir, eliminar, asignar): permiso "configuracion".
@ApiTags('sonidos')
@ApiBearerAuth()
@Controller('sonidos')
export class SonidosController {
  constructor(private readonly sonidos: SonidosService) {}

  @Get('configuracion')
  configuracion() {
    return this.sonidos.configuracion();
  }

  @RequierePermiso('configuracion')
  @Put('configuracion')
  guardarConfiguracion(@Body({ schema: configuracionSonidosSchema }) dto: ConfiguracionSonidosDto) {
    return this.sonidos.guardarConfiguracion(dto);
  }

  @RequierePermiso('configuracion')
  @Get()
  listar() {
    return this.sonidos.listar();
  }

  // POST /api/sonidos?nombre=Caja   Content-Type: application/octet-stream, cuerpo = archivo MP3/WAV
  @RequierePermiso('configuracion')
  @Post()
  subir(@Query({ schema: subirSonidoSchema }) dto: SubirSonidoDto, @Req() req: Request) {
    return this.sonidos.subir(dto, req.body);
  }

  // El audio de un sonido nunca cambia (un archivo nuevo es otro id): el navegador lo guarda en caché.
  @Get(':id/audio')
  async audio(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const { tipo, datos } = await this.sonidos.audio(id);
    res.set({ 'Content-Type': tipo, 'Content-Length': String(datos.length), 'Cache-Control': 'private, max-age=31536000, immutable' });
    res.send(datos);
  }

  @RequierePermiso('configuracion')
  @Delete(':id')
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.sonidos.eliminar(id);
  }
}
