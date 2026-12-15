import { RequiereModulo } from '../../sistema/modulos/modulo.guard.js';
import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';

import { buscarSchema, type BuscarQuery } from '../ventas/ventas.schemas.js';
import { nueva, cambio, cobro, catalogo } from './cotizaciones.schemas.js';
import type { NuevaCotizacion, CambioEstado, CobroCotizacion, CatalogoQuery } from './cotizaciones.types.js';
import { CotizacionesService } from './cotizaciones.service.js';
@RequiereModulo('cotizaciones')
@RequierePermiso('cotizaciones')
@Controller('cotizaciones')
export class CotizacionesController {
  constructor(private readonly servicio: CotizacionesService) {}
  @Get('productos') productos(@Query({ schema: buscarSchema }) q: BuscarQuery) {
    return this.servicio.productos(q);
  }
  @Get('catalogo/filtros') filtrosCatalogo() {
    return this.servicio.filtrosCatalogo();
  }
  @Get('catalogo/:id') fichaCatalogo(@Param('id', ParseIntPipe) id: number) {
    return this.servicio.fichaCatalogo(id);
  }
  @Get('catalogo') catalogo(@Query({ schema: catalogo }) q: CatalogoQuery) {
    return this.servicio.catalogo(q);
  }
  @Get('clientes') clientes(@Query({ schema: buscarSchema }) q: BuscarQuery) {
    return this.servicio.clientes(q);
  }
  @Get('resumen') resumen(@Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    return this.servicio.resumen(desde, hasta);
  }
  @Get() async listar(@Query('antes') antes?: string, @Query('q') q?: string) {
    return this.servicio.listar(antes, q);
  }
  @Post() crear(@Body({ schema: nueva }) d: NuevaCotizacion, @UsuarioActual() u: UsuarioSesion) {
    return this.servicio.crear(d, u);
  }
  @Post(':id/estado') async estado(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: cambio }) d: CambioEstado,
    @UsuarioActual() u: UsuarioSesion,
  ) {
    return this.servicio.estado(id, d, u);
  }
  @Post(':id/venta') async convertir(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: cobro }) d: CobroCotizacion,
    @UsuarioActual() u: UsuarioSesion,
  ) {
    return this.servicio.convertir(id, d, u);
  }
}
