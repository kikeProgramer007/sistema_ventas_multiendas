import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { CierresService } from './cierres.service.js';
import { cierresSchema, exportarCierresSchema, type CierresQuery, type ExportarCierresQuery } from './reportes.schemas.js';
import { ReportesService } from './reportes.service.js';
import { ReportesPdfService } from './reportes-pdf.service.js';
import { ReportesExcelService } from './reportes-excel.service.js';
import { anioSchema, periodoSchema, rotacionSchema, type AnioQuery, type PeriodoQuery, type RotacionQuery } from './reportes.schemas.js';
import { ProductosVendidosService } from './productos-vendidos.service.js';
import { DetalleVentasService } from './detalle-ventas.service.js';
import { detalleVentasSchema, exportarDetalleVentasSchema, type DetalleVentasQuery, type ExportarDetalleVentasQuery } from './reportes.schemas.js';
import { ExportacionService } from '../../shared/exportacion/exportacion.service.js';
import { exportarProductosVendidosSchema, productosVendidosSchema, type ExportarProductosVendidosQuery, type ProductosVendidosQuery } from './reportes.schemas.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// /api/reportes   (permiso: ventas — "Historial de ventas y reportes")
@ApiTags('reportes')
@ApiBearerAuth()
@RequierePermiso('ventas')
@Controller('reportes')
export class ReportesController {
  constructor(
    private readonly cierres: CierresService,
    private readonly reportes: ReportesService,
    private readonly pdf: ReportesPdfService,
    private readonly excel: ReportesExcelService,
    private readonly vendidos: ProductosVendidosService,
    private readonly detalleVentas: DetalleVentasService,
    private readonly exportacion: ExportacionService,
  ) {}

  @Get('cierres')
  @RequierePermiso('arqueo')
  cierresCaja(@Query({ schema: cierresSchema }) query: CierresQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.cierres.listar(query, usuario);
  }

  @Get('cierres/exportar')
  @RequierePermiso('arqueo')
  async exportarCierres(
    @Query({ schema: exportarCierresSchema }) query: ExportarCierresQuery,
    @UsuarioActual() usuario: UsuarioSesion,
    @Res() res: Response,
  ) {
    await this.exportacion.enviar(res, query.formato, await this.cierres.exportar(query, usuario), usuario);
  }

  // GET /api/reportes/detalle-ventas?desde&hasta&usuarioIds&metodos -> "Reporte de ventas": una fila por venta (costo y ganancia solo admin)
  @Get('detalle-ventas')
  detalleDeVentas(@Query({ schema: detalleVentasSchema }) query: DetalleVentasQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.detalleVentas.listar(query, usuario);
  }

  // GET /api/reportes/detalle-ventas/exportar?formato=pdf|excel&…mismos filtros
  @Get('detalle-ventas/exportar')
  async detalleDeVentasExportar(
    @Query({ schema: exportarDetalleVentasSchema }) query: ExportarDetalleVentasQuery,
    @UsuarioActual() usuario: UsuarioSesion,
    @Res() res: Response,
  ) {
    await this.exportacion.enviar(res, query.formato, await this.detalleVentas.exportar(query, usuario), usuario);
  }

  // GET /api/reportes/productos-vendidos?desde&hasta&tipo=productos|servicios&usuarioIds&q
  // (costo y ganancia solo para el administrador)
  @Get('productos-vendidos')
  productosVendidos(@Query({ schema: productosVendidosSchema }) query: ProductosVendidosQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.vendidos.listar(query, usuario);
  }

  // GET /api/reportes/productos-vendidos/exportar?formato=pdf|excel&…mismos filtros
  @Get('productos-vendidos/exportar')
  async productosVendidosExportar(
    @Query({ schema: exportarProductosVendidosSchema }) query: ExportarProductosVendidosQuery,
    @UsuarioActual() usuario: UsuarioSesion,
    @Res() res: Response,
  ) {
    await this.exportacion.enviar(res, query.formato, await this.vendidos.exportar(query, usuario), usuario);
  }

  // GET /api/reportes/ventas?desde=2026-11-01&hasta=2026-11-30
  @Get('ventas')
  ventas(@Query({ schema: periodoSchema }) periodo: PeriodoQuery) {
    return this.reportes.ventas(periodo);
  }

  // GET /api/reportes/ventas/pdf?desde=2026-11-01&hasta=2026-11-30 -> PDF tamaño carta
  @ApiProduces('application/pdf')
  @Get('ventas/pdf')
  async ventasPdf(@Query({ schema: periodoSchema }) periodo: PeriodoQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarPdf(res, await this.pdf.ventas(periodo, usuario.nombre), `reporte-ventas_${periodo.desde}_a_${periodo.hasta}.pdf`);
  }

  // GET /api/reportes/horas?desde&hasta -> hora pico
  @Get('horas')
  horas(@Query({ schema: periodoSchema }) periodo: PeriodoQuery) {
    return this.reportes.horas(periodo);
  }

  // GET /api/reportes/rotacion?desde&hasta&objetivo=30 -> mayor rotación y compra sugerida
  @Get('rotacion')
  rotacion(@Query({ schema: rotacionSchema }) query: RotacionQuery) {
    return this.reportes.rotacion(query);
  }

  @ApiProduces(XLSX)
  @Get('rotacion/excel')
  async rotacionExcel(@Query({ schema: rotacionSchema }) query: RotacionQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarExcel(res, await this.excel.rotacion(query, usuario), `rotacion_${query.desde}_a_${query.hasta}.xlsx`);
  }

  // GET /api/reportes/mensual?anio=2026 -> ventas por mes (la ganancia solo para el administrador)
  @Get('mensual')
  mensual(@Query({ schema: anioSchema }) query: AnioQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.reportes.mensual(query, veGanancia(usuario));
  }

  @ApiProduces('application/pdf')
  @Get('mensual/pdf')
  async mensualPdf(@Query({ schema: anioSchema }) query: AnioQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarPdf(res, await this.pdf.mensual(query, veGanancia(usuario), usuario.nombre), `ventas-por-mes_${query.anio}.pdf`);
  }

  // GET /api/reportes/vencimientos/excel -> .xlsx con vencidos en rojo y por vencer en naranja
  @ApiProduces(XLSX)
  @Get('vencimientos/excel')
  async vencimientosExcel(@UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarExcel(res, await this.excel.vencimientos(usuario), `vencimientos_${new Date().toLocaleDateString('en-CA')}.xlsx`);
  }

  // GET /api/reportes/inventario
  @Get('inventario')
  inventario() {
    return this.reportes.inventario();
  }

  // GET /api/reportes/vencimientos -> lotes vencidos y por vencer (días de Configuración)
  @Get('vencimientos')
  vencimientos() {
    return this.reportes.vencimientos();
  }

  // GET /api/reportes/vencimientos/pdf
  @ApiProduces('application/pdf')
  @Get('vencimientos/pdf')
  async vencimientosPdf(@UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarPdf(res, await this.pdf.vencimientos(usuario.nombre), `vencimientos_${new Date().toLocaleDateString('en-CA')}.pdf`);
  }

  // GET /api/reportes/faltantes -> agotados y con stock bajo
  @Get('faltantes')
  faltantes() {
    return this.reportes.faltantes();
  }

  // GET /api/reportes/inventario/pdf -> PDF tamaño carta
  @ApiProduces('application/pdf')
  @Get('inventario/pdf')
  async inventarioPdf(@UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarPdf(res, await this.pdf.inventario(usuario.nombre), `reporte-inventario_${new Date().toLocaleDateString('en-CA')}.pdf`);
  }
}

function enviarPdf(res: Response, pdf: Buffer, nombre: string) {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename="${nombre}"`,
    'Cache-Control': 'no-store',
  });
  res.send(pdf);
}


function enviarExcel(res: Response, archivo: Buffer, nombre: string) {
  res.set({ 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="${nombre}"`, 'Cache-Control': 'no-store' });
  res.send(archivo);
}

/** La ganancia solo la ve el administrador (decisión de la farmacia). */
function veGanancia(usuario: UsuarioSesion) {
  return usuario.esAdmin;
}
