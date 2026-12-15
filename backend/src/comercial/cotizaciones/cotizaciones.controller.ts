import { z } from 'zod';
import type { Response } from 'express';
import { listadoSchema } from '../../shared/utilidades/paginacion.js';
import { formatoSchema } from '../../shared/exportacion/exportacion.types.js';
import { ExportacionService } from '../../shared/exportacion/exportacion.service.js';
import { RequiereModulo } from '../../sistema/modulos/modulo.guard.js';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Res,
  Query,
} from '@nestjs/common';
import {
  RequierePermiso,
  UsuarioActual,
} from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';

import { buscarSchema, type BuscarQuery } from '../ventas/ventas.schemas.js';
import { nueva, cambio, cobro, catalogo } from './cotizaciones.schemas.js';
import type {
  NuevaCotizacion,
  CambioEstado,
  CobroCotizacion,
  CatalogoQuery,
} from './cotizaciones.types.js';
import { CotizacionesService } from './cotizaciones.service.js';
const historialSchema = listadoSchema.extend({
  estado: z
    .enum([
      'BORRADOR',
      'PENDIENTE',
      'APROBADA',
      'VENCIDA',
      'RECHAZADA',
      'ANULADA',
      'CONVERTIDA',
    ])
    .optional(),
});
const reporteSchema = historialSchema.extend({ formato: formatoSchema });
@RequiereModulo('cotizaciones')
@RequierePermiso('cotizaciones')
@Controller('cotizaciones')
export class CotizacionesController {
  constructor(
    private readonly servicio: CotizacionesService,
    private readonly exportacion: ExportacionService,
  ) {}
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
  @Get('resumen') resumen(
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return this.servicio.resumen(desde, hasta);
  }
  @Get('historial') historial(
    @Query({ schema: historialSchema }) q: z.infer<typeof historialSchema>,
  ) {
    return this.servicio.historial(q);
  }
  @Get('historial/:id') documento(@Param('id', ParseIntPipe) id: number) {
    return this.servicio.documento(id);
  }
  @Get('exportar') async exportar(
    @Query({ schema: reporteSchema }) q: z.infer<typeof reporteSchema>,
    @UsuarioActual() u: UsuarioSesion,
    @Res() res: Response,
  ) {
    await this.exportacion.enviar(
      res,
      q.formato,
      await this.servicio.reporte(q),
      u,
    );
  }
  @Get() async listar(@Query('antes') antes?: string, @Query('q') q?: string) {
    return this.servicio.listar(antes, q);
  }
  @Post() crear(
    @Body({ schema: nueva }) d: NuevaCotizacion,
    @UsuarioActual() u: UsuarioSesion,
  ) {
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
