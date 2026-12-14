import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ExportacionService } from '../../shared/exportacion/exportacion.service.js';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { ComprasService } from './compras.service.js';
import {
  anularCompraSchema,
  buscarProductosCompraSchema,
  crearCompraSchema,
  exportarComprasSchema,
  listadoComprasSchema,
  type AnularCompraDto,
  type BuscarProductosCompraQuery,
  type CrearCompraDto,
  type ExportarComprasQuery,
  type ListadoComprasQuery,
} from './compras.schemas.js';

// /api/compras  (permiso: compras; anular: solo administrador)
@ApiTags('compras')
@ApiBearerAuth()
@RequierePermiso('compras')
@Controller('compras')
export class ComprasController {
  constructor(
    private readonly compras: ComprasService,
    private readonly exportacion: ExportacionService,
  ) {}

  // GET /api/compras/usuarios -> opciones del filtro "Usuario"
  @Get('usuarios')
  usuarios() {
    return this.compras.usuarios();
  }

  // GET /api/compras/exportar?formato=pdf|excel&estado&proveedorId&usuarioId&desde&hasta&q
  @Get('exportar')
  async exportar(@Query({ schema: exportarComprasSchema }) query: ExportarComprasQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    await this.exportacion.enviar(res, query.formato, await this.compras.exportar(query), usuario);
  }

  // GET /api/compras/productos?q=paracetamol&proveedorId=2
  @Get('productos')
  buscarProductos(@Query({ schema: buscarProductosCompraSchema }) query: BuscarProductosCompraQuery) {
    return this.compras.buscarProductos(query);
  }

  @Get()
  listar(@Query({ schema: listadoComprasSchema }) query: ListadoComprasQuery) {
    return this.compras.listar(query);
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.compras.obtener(id);
  }

  @Post()
  registrar(@Body({ schema: crearCompraSchema }) dto: CrearCompraDto, @UsuarioActual() usuario: UsuarioSesion) {
    return this.compras.registrar(dto, usuario);
  }

  @Post(':id/anular')
  @HttpCode(200)
  anular(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: anularCompraSchema }) dto: AnularCompraDto,
    @UsuarioActual() usuario: UsuarioSesion,
  ) {
    return this.compras.anular(id, dto, usuario);
  }
}
