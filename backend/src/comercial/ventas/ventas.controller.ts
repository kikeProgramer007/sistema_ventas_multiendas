import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { VentasService } from './ventas.service.js';
import { TicketService } from './ticket.service.js';
import { ExportacionService } from '../../shared/exportacion/exportacion.service.js';
import { clienteSchema, type ClienteDto } from '../clientes/clientes.schemas.js';
import { catalogo as catalogoSchema } from '../cotizaciones/cotizaciones.schemas.js';
import type { CatalogoQuery } from '../cotizaciones/cotizaciones.types.js';
import {
  anularVentaSchema,
  buscarSchema,
  crearVentaSchema,
  exportarVentasSchema,
  listadoVentasSchema,
  type AnularVentaDto,
  type BuscarQuery,
  type CrearVentaDto,
  type ExportarVentasQuery,
  type ListadoVentasQuery,
} from './ventas.schemas.js';

// /api/ventas
// Registrar y buscar (pantalla de caja): permiso "nueva_venta".
// Historial, detalle y ticket: permiso "ventas" o "nueva_venta" (la caja reimprime su ticket).
@ApiTags('ventas')
@ApiBearerAuth()
@Controller('ventas')
export class VentasController {
  constructor(
    private readonly ventas: VentasService,
    private readonly tickets: TicketService,
    private readonly exportacion: ExportacionService,
  ) {}

  // GET /api/ventas/productos?q=paracetamol  -> buscador de la caja
  @RequierePermiso('nueva_venta')
  @Get('productos')
  buscarProductos(@Query({ schema: buscarSchema }) query: BuscarQuery) {
    return this.ventas.buscarProductos(query);
  }

  // GET /api/ventas/catalogo  -> catálogo con imágenes de la caja (el mismo de Cotizaciones)
  @RequierePermiso('nueva_venta')
  @Get('catalogo/filtros')
  filtrosCatalogo() {
    return this.ventas.filtrosCatalogo();
  }

  @RequierePermiso('nueva_venta')
  @Get('catalogo/:id')
  fichaCatalogo(@Param('id', ParseIntPipe) id: number) {
    return this.ventas.fichaCatalogo(id);
  }

  @RequierePermiso('nueva_venta')
  @Get('catalogo')
  catalogo(@Query({ schema: catalogoSchema }) query: CatalogoQuery) {
    return this.ventas.catalogo(query);
  }

  // GET /api/ventas/clientes?q=juan  -> selector de cliente de la caja
  @RequierePermiso('nueva_venta', 'ventas')
  @Get('clientes')
  buscarClientes(@Query({ schema: buscarSchema }) query: BuscarQuery) {
    return this.ventas.buscarClientes(query);
  }

  // POST /api/ventas/clientes  -> registrar un cliente nuevo desde la caja (sin el permiso "clientes")
  @RequierePermiso('nueva_venta')
  @Post('clientes')
  crearCliente(@Body({ schema: clienteSchema }) dto: ClienteDto) {
    return this.ventas.crearCliente(dto);
  }

  @RequierePermiso('nueva_venta')
  @Post()
  registrar(@Body({ schema: crearVentaSchema }) dto: CrearVentaDto, @UsuarioActual() usuario: UsuarioSesion) {
    return this.ventas.registrar(dto, usuario);
  }

  // GET /api/ventas/mias -> ventas del vendedor en su turno (reimprimir tickets)
  @RequierePermiso('nueva_venta')
  @Get('mias')
  mias(@UsuarioActual() usuario: UsuarioSesion) {
    return this.ventas.mias(usuario);
  }

  @RequierePermiso('ventas')
  @Get()
  listar(@Query({ schema: listadoVentasSchema }) query: ListadoVentasQuery) {
    return this.ventas.listar(query);
  }

  // GET /api/ventas/vendedores -> opciones del filtro "Vendedor"
  @RequierePermiso('ventas')
  @Get('vendedores')
  vendedores() {
    return this.ventas.vendedores();
  }

  // GET /api/ventas/exportar?formato=pdf|excel&estado&metodo&usuarioId&clienteId&desde&hasta&q
  @ApiProduces('application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @RequierePermiso('ventas')
  @Get('exportar')
  async exportar(@Query({ schema: exportarVentasSchema }) query: ExportarVentasQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    await this.exportacion.enviar(res, query.formato, await this.ventas.exportar(query), usuario);
  }

  @RequierePermiso('ventas', 'nueva_venta')
  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.ventas.obtener(id);
  }

  // POST /api/ventas/:id/anular  { "motivo": "Cliente devolvió el producto" }
  // Permiso propio: el cajero vende, pero anular lo decide quien tenga este permiso.
  @RequierePermiso('anular_ventas')
  @Post(':id/anular')
  @HttpCode(200)
  anular(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: anularVentaSchema }) dto: AnularVentaDto,
    @UsuarioActual() usuario: UsuarioSesion,
  ) {
    return this.ventas.anular(id, dto, usuario);
  }

  // GET /api/ventas/:id/ticket -> PDF de 80 mm
  @RequierePermiso('ventas', 'nueva_venta')
  @ApiProduces('application/pdf')
  @Get(':id/ticket')
  async ticket(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const pdf = await this.tickets.generar(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="ticket-${String(id).padStart(6, '0')}.pdf"`,
      'Cache-Control': 'no-store',
    });
    res.send(pdf);
  }
}
