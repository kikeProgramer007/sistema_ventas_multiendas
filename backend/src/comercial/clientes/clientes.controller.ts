import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { ExportacionService } from '../../shared/exportacion/exportacion.service.js';
import { ClientesService } from './clientes.service.js';
import {
  clienteSchema,
  exportarClientesSchema,
  listadoClientesSchema,
  type ClienteDto,
  type ExportarClientesQuery,
  type ListadoClientesQuery,
} from './clientes.schemas.js';

// /api/clientes   (permiso: clientes)
@ApiTags('clientes')
@ApiBearerAuth()
@RequierePermiso('clientes')
@Controller('clientes')
export class ClientesController {
  constructor(
    private readonly clientes: ClientesService,
    private readonly exportacion: ExportacionService,
  ) {}

  // GET /api/clientes?q=juan&pagina=1&porPagina=10&compras=con&desde&hasta
  @Get()
  listar(@Query({ schema: listadoClientesSchema }) query: ListadoClientesQuery) {
    return this.clientes.listar(query);
  }

  // GET /api/clientes/exportar?formato=pdf|excel&...mismos filtros
  @Get('exportar')
  async exportar(@Query({ schema: exportarClientesSchema }) query: ExportarClientesQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    await this.exportacion.enviar(res, query.formato, await this.clientes.exportar(query), usuario);
  }

  @Post()
  crear(@Body({ schema: clienteSchema }) dto: ClienteDto) {
    return this.clientes.crear(dto);
  }

  @Patch(':id')
  editar(@Param('id', ParseIntPipe) id: number, @Body({ schema: clienteSchema }) dto: ClienteDto) {
    return this.clientes.editar(id, dto);
  }

  @Delete(':id')
  desactivar(@Param('id', ParseIntPipe) id: number) {
    return this.clientes.desactivar(id);
  }
}
