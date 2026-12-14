import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ExportacionService } from '../../shared/exportacion/exportacion.service.js';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { UsuariosService } from './usuarios.service.js';
import {
  crearUsuarioSchema,
  editarUsuarioSchema,
  exportarUsuariosSchema,
  listadoUsuariosSchema,
  restablecerClaveSchema,
  type CrearUsuarioDto,
  type EditarUsuarioDto,
  type ExportarUsuariosQuery,
  type ListadoUsuariosQuery,
  type RestablecerClaveDto,
} from './usuarios.schemas.js';

// /api/usuarios   (permiso: usuarios)
@ApiTags('usuarios')
@ApiBearerAuth()
@RequierePermiso('usuarios')
@Controller('usuarios')
export class UsuariosController {
  constructor(
    private readonly usuarios: UsuariosService,
    private readonly exportacion: ExportacionService,
  ) {}

  @Get()
  listar(@Query({ schema: listadoUsuariosSchema }) query: ListadoUsuariosQuery) {
    return this.usuarios.listar(query);
  }

  // GET /api/usuarios/exportar?formato=pdf|excel&rol&permiso&q
  @Get('exportar')
  async exportar(@Query({ schema: exportarUsuariosSchema }) query: ExportarUsuariosQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    await this.exportacion.enviar(res, query.formato, await this.usuarios.exportar(query), usuario);
  }

  // Lista de permisos disponibles para asignar (checkboxes del formulario).
  @Get('permisos')
  permisos() {
    return this.usuarios.listarPermisos();
  }

  @Post()
  crear(@Body({ schema: crearUsuarioSchema }) dto: CrearUsuarioDto) {
    return this.usuarios.crear(dto);
  }

  @Patch(':id')
  editar(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: editarUsuarioSchema }) dto: EditarUsuarioDto,
    @UsuarioActual() actual: UsuarioSesion,
  ) {
    return this.usuarios.editar(id, dto, actual.id);
  }

  // El administrador asigna una contraseña nueva (ej: el usuario la olvidó).
  @Patch(':id/clave')
  restablecerClave(@Param('id', ParseIntPipe) id: number, @Body({ schema: restablecerClaveSchema }) dto: RestablecerClaveDto) {
    return this.usuarios.restablecerClave(id, dto.clave);
  }

  @Delete(':id')
  desactivar(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioSesion) {
    return this.usuarios.desactivar(id, actual.id);
  }
}
