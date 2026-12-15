import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ExportacionService } from '../../shared/exportacion/exportacion.service.js';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { ProductosService } from './productos.service.js';
import {
  ajusteSchema,
  crearProductoSchema,
  exportarProductosSchema,
  listadoProductosSchema,
  productoSchema,
  type AjusteDto,
  type CrearProductoDto,
  type ExportarProductosQuery,
  type ListadoProductosQuery,
  type ProductoDto,
  type VistaAjusteQuery,
  vistaAjusteSchema,
} from './productos.schemas.js';

// /api/productos   (permiso: productos)
@RequierePermiso('productos')
@ApiTags('productos')
@ApiBearerAuth()
@Controller('productos')
export class ProductosController {
  constructor(
    private readonly productos: ProductosService,
    private readonly exportacion: ExportacionService,
  ) {}

  // GET /api/productos?q=paracetamol&pagina=1&porPagina=10&alerta=stock_bajo
  @Get()
  listar(@Query({ schema: listadoProductosSchema }) query: ListadoProductosQuery) {
    return this.productos.listar(query);
  }

  // GET /api/productos/exportar?formato=pdf|excel&stock&vencimiento&tipoId&presentacionId&laboratorioId&q
  @Get('exportar')
  async exportar(@Query({ schema: exportarProductosSchema }) query: ExportarProductosQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    await this.exportacion.enviar(res, query.formato, await this.productos.exportar(query), usuario);
  }

  // GET /api/productos/resumen  (va antes de :id para que "resumen" no se tome como id)
  @Get('resumen')
  resumen() {
    return this.productos.resumen();
  }

  // GET /api/productos/siguiente-codigo  (código correlativo sugerido para un producto nuevo)
  @Get('siguiente-codigo')
  siguienteCodigo() {
    return this.productos.siguienteCodigo();
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.productos.obtener(id);
  }

  // POST /api/productos  (se crea sin stock: la mercadería entra con Nueva compra)
  @Post()
  crear(@Body({ schema: crearProductoSchema }) dto: CrearProductoDto) {
    return this.productos.crear(dto);
  }

  // POST /api/productos/:id/ajustes  { "cantidad": -2, "motivo": "Rotura" }
  @Post(':id/ajustes')
  ajustar(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: ajusteSchema }) dto: AjusteDto,
    @UsuarioActual() usuario: UsuarioSesion,
  ) {
    return this.productos.ajustar(id, dto, usuario);
  }

  // GET /api/productos/:id/lotes -> lotes con stock (ficha "Ver")
  @Get(':id/lotes')
  lotes(@Param('id', ParseIntPipe) id: number) {
    return this.productos.lotes(id);
  }

  // GET /api/productos/:id/ajustes/vista-previa?cantidad=-5 -> lotes que cambiarían (no guarda nada)
  @Get(':id/ajustes/vista-previa')
  vistaPreviaAjuste(@Param('id', ParseIntPipe) id: number, @Query({ schema: vistaAjusteSchema }) query: VistaAjusteQuery) {
    return this.productos.vistaPreviaAjuste(id, query);
  }

  @Patch(':id')
  editar(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: productoSchema }) dto: ProductoDto,
  ) {
    return this.productos.editar(id, dto);
  }

  @Delete(':id')
  desactivar(@Param('id', ParseIntPipe) id: number) {
    return this.productos.desactivar(id);
  }
}
