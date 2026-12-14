import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { ExportacionService } from '../../shared/exportacion/exportacion.service.js';
import { IngresosService } from './ingresos.service.js';
import {
  anularIngresoSchema,
  crearIngresoSchema,
  exportarIngresosSchema,
  listadoIngresosSchema,
  MOTIVOS_ANULAR_INGRESO,
  type AnularIngresoDto,
  type CrearIngresoDto,
  type ExportarIngresosQuery,
  type ListadoIngresosQuery,
} from './ingresos.schemas.js';

// /api/ingresos  (permiso: ingresos; anular: solo administrador)
@ApiTags('ingresos')
@ApiBearerAuth()
@RequierePermiso('ingresos')
@Controller('ingresos')
export class IngresosController {
  constructor(
    private readonly ingresos: IngresosService,
    private readonly exportacion: ExportacionService,
  ) {}

  @Get()
  listar(@Query({ schema: listadoIngresosSchema }) query: ListadoIngresosQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.ingresos.listar(query, usuario);
  }

  @Get('usuarios')
  usuarios(@UsuarioActual() usuario: UsuarioSesion) {
    if (!usuario.esAdmin) return [{ id: usuario.id, nombre: usuario.nombre }];
    return this.ingresos.usuarios();
  }

  @Get('motivos-anulacion')
  motivos() {
    return MOTIVOS_ANULAR_INGRESO;
  }

  // GET /api/ingresos/exportar?formato=pdf|excel&...mismos filtros
  @Get('exportar')
  async exportar(@Query({ schema: exportarIngresosSchema }) query: ExportarIngresosQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    await this.exportacion.enviar(res, query.formato, await this.ingresos.exportar(query, usuario), usuario);
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioSesion) {
    return this.ingresos.obtener(id, usuario);
  }

  @Post()
  registrar(@Body({ schema: crearIngresoSchema }) dto: CrearIngresoDto, @UsuarioActual() usuario: UsuarioSesion) {
    return this.ingresos.registrar(dto, usuario);
  }

  @HttpCode(200)
  @Post(':id/anular')
  anular(@Param('id', ParseIntPipe) id: number, @Body({ schema: anularIngresoSchema }) dto: AnularIngresoDto, @UsuarioActual() usuario: UsuarioSesion) {
    return this.ingresos.anular(id, dto, usuario);
  }
}
