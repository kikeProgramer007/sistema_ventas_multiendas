import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { NotificacionesService } from './notificaciones.service.js';
import {
  crearNotificacionSchema,
  listarNotificacionesSchema,
  type CrearNotificacionDto,
  type ListarNotificacionesQuery,
} from './notificaciones.schemas.js';

// /api/notificaciones — cualquier usuario con sesión; cada uno ve solo lo que le corresponde.
@ApiTags('notificaciones')
@ApiBearerAuth()
@Controller('notificaciones')
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  @Get()
  listar(@UsuarioActual() usuario: UsuarioSesion, @Query({ schema: listarNotificacionesSchema }) query: ListarNotificacionesQuery) {
    return this.notificaciones.listar(usuario, query);
  }

  @Get('programadas')
  programadas(@UsuarioActual() usuario: UsuarioSesion) {
    return this.notificaciones.programadas(usuario);
  }

  @Post()
  crear(@UsuarioActual() usuario: UsuarioSesion, @Body({ schema: crearNotificacionSchema }) dto: CrearNotificacionDto) {
    return this.notificaciones.crear(usuario, dto);
  }

  // Va antes de ":id/leida".
  @Post('leidas')
  @HttpCode(200)
  marcarTodas(@UsuarioActual() usuario: UsuarioSesion) {
    return this.notificaciones.marcarTodas(usuario);
  }

  @Post(':id/leida')
  @HttpCode(200)
  marcarLeida(@UsuarioActual() usuario: UsuarioSesion, @Param('id', ParseIntPipe) id: number) {
    return this.notificaciones.marcarLeida(usuario, id);
  }

  @Delete(':id')
  eliminar(@UsuarioActual() usuario: UsuarioSesion, @Param('id', ParseIntPipe) id: number) {
    return this.notificaciones.eliminar(usuario, id);
  }
}
