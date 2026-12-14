import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { ExportacionService } from '../../shared/exportacion/exportacion.service.js';
import { GastosService } from './gastos.service.js';
import {
  anularGastoSchema,
  crearGastoSchema,
  exportarGastosSchema,
  listadoGastosSchema,
  MOTIVOS_ANULAR_GASTO,
  type AnularGastoDto,
  type CrearGastoDto,
  type ExportarGastosQuery,
  type ListadoGastosQuery,
} from './gastos.schemas.js';

// /api/gastos  (permiso: gastos; anular: solo administrador)
@ApiTags('gastos')
@ApiBearerAuth()
@RequierePermiso('gastos')
@Controller('gastos')
export class GastosController {
  constructor(
    private readonly gastos: GastosService,
    private readonly exportacion: ExportacionService,
  ) {}

  @Get()
  listar(@Query({ schema: listadoGastosSchema }) query: ListadoGastosQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.gastos.listar(query, usuario);
  }

  @Get('usuarios')
  usuarios(@UsuarioActual() usuario: UsuarioSesion) {
    if (!usuario.esAdmin) return [{ id: usuario.id, nombre: usuario.nombre }];
    return this.gastos.usuarios();
  }

  @Get('motivos-anulacion')
  motivos() {
    return MOTIVOS_ANULAR_GASTO;
  }

  // GET /api/gastos/exportar?formato=pdf|excel&...mismos filtros
  @Get('exportar')
  async exportar(@Query({ schema: exportarGastosSchema }) query: ExportarGastosQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    await this.exportacion.enviar(res, query.formato, await this.gastos.exportar(query, usuario), usuario);
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioSesion) {
    return this.gastos.obtener(id, usuario);
  }

  @Post()
  registrar(@Body({ schema: crearGastoSchema }) dto: CrearGastoDto, @UsuarioActual() usuario: UsuarioSesion) {
    return this.gastos.registrar(dto, usuario);
  }

  @HttpCode(200)
  @Post(':id/anular')
  anular(@Param('id', ParseIntPipe) id: number, @Body({ schema: anularGastoSchema }) dto: AnularGastoDto, @UsuarioActual() usuario: UsuarioSesion) {
    return this.gastos.anular(id, dto, usuario);
  }
}
