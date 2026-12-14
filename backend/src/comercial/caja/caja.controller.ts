import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { CajaService } from './caja.service.js';
import { CajaPdfService } from './caja-pdf.service.js';
import { TurnosService } from './turnos.service.js';
import { TicketCajaService } from './ticket-caja.service.js';
import {
  abrirTurnoSchema,
  arqueoSchema,
  cerrarTurnoSchema,
  detalleArqueoSchema,
  fechaSchema,
  periodoTurnosSchema,
  type PeriodoTurnosQuery,
  type AbrirTurnoDto,
  type ArqueoQuery,
  type CerrarTurnoDto,
  type DetalleArqueoQuery,
  type FechaQuery,
} from './caja.schemas.js';

// /api/caja  (permiso: arqueo — "Arqueo de caja y ganancias")
@ApiTags('caja')
@ApiBearerAuth()
@RequierePermiso('arqueo')
@Controller('caja')
export class CajaController {
  constructor(
    private readonly caja: CajaService,
    private readonly turnos: TurnosService,
    private readonly pdf: CajaPdfService,
    private readonly ticket: TicketCajaService,
  ) {}

  // ---- Turno del propio vendedor (permiso nueva_venta) ----

  // GET /api/caja/turno -> mi caja abierta (o null)
  @RequierePermiso('nueva_venta')
  @Get('turno')
  turnoActual(@UsuarioActual() usuario: UsuarioSesion) {
    return this.turnos.actual(usuario);
  }

  // POST /api/caja/turno/abrir  { "montoInicial": "100" }
  @RequierePermiso('nueva_venta')
  @Post('turno/abrir')
  abrir(@Body({ schema: abrirTurnoSchema }) dto: AbrirTurnoDto, @UsuarioActual() usuario: UsuarioSesion) {
    return this.turnos.abrir(usuario, dto);
  }

  // POST /api/caja/turno/cerrar  { "contado": "350.50", "observacion": "" }
  @RequierePermiso('nueva_venta')
  @Post('turno/cerrar')
  @HttpCode(200)
  cerrar(@Body({ schema: cerrarTurnoSchema }) dto: CerrarTurnoDto, @UsuarioActual() usuario: UsuarioSesion) {
    return this.turnos.cerrar(usuario, dto);
  }

  // GET /api/caja/turnos/:id/pdf -> comprobante de cierre (el dueño o quien tiene permiso de arqueo)
  @RequierePermiso('nueva_venta', 'arqueo')
  @ApiProduces('application/pdf')
  @Get('turnos/:id/pdf')
  async turnoPdf(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    const pdf = await this.pdf.cierre(id, usuario);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="cierre-caja_${id}.pdf"`, 'Cache-Control': 'no-store' });
    res.send(pdf);
  }

  // GET /api/caja/turnos/:id/ticket -> ticket de 80 mm: estado actual (abierta) o comprobante de cierre
  @RequierePermiso('nueva_venta', 'arqueo')
  @ApiProduces('application/pdf')
  @Get('turnos/:id/ticket')
  async turnoTicket(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    const pdf = await this.ticket.generar(id, usuario);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="caja_${id}.pdf"`, 'Cache-Control': 'no-store' });
    res.send(pdf);
  }

  // ---- Para el administrador (permiso arqueo) ----

  // GET /api/caja/turnos?fecha=2026-11-29 -> cierres de caja del día
  @Get('turnos/opciones')
  opciones(@Query({ schema: periodoTurnosSchema }) q: PeriodoTurnosQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.turnos.opciones(q, usuario);
  }

  @Get('turnos')
  turnosDelDia(@Query({ schema: fechaSchema }) query: FechaQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.turnos.delDia(query.fecha, usuario);
  }

  // GET /api/caja/arqueo?fecha=2026-11-29&usuarioId=2
  @Get('arqueo')
  arqueo(@Query({ schema: arqueoSchema }) query: ArqueoQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.caja.arqueo(query, usuario);
  }

  // GET /api/caja/arqueo/detalle?fecha=…&turnoId=…&tipo=servicios -> lista detrás de un monto (solo consulta)
  @Get('arqueo/detalle')
  arqueoDetalle(@Query({ schema: detalleArqueoSchema }) query: DetalleArqueoQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.caja.detalle(query, usuario);
  }

  // GET /api/caja/arqueo/pdf?fecha=2026-11-29&contado=350.50
  @ApiProduces('application/pdf')
  @Get('arqueo/pdf')
  async arqueoPdf(@Query({ schema: arqueoSchema }) query: ArqueoQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    const pdf = await this.pdf.arqueo(query, usuario);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="arqueo_${query.fecha}.pdf"`,
      'Cache-Control': 'no-store',
    });
    res.send(pdf);
  }
}
