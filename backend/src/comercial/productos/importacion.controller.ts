import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Controller, Get, HttpCode, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { RequierePermiso } from '../../core/auth/auth.decorators.js';
import { ImportacionProductosService } from './importacion.service.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// /api/productos/importar   (permiso: productos)
// El Excel se sube tal cual (Content-Type: application/octet-stream, cuerpo = el archivo .xlsx).
@RequierePermiso('productos')
@ApiTags('productos')
@ApiBearerAuth()
@Controller('productos/importar')
export class ImportacionProductosController {
  constructor(private readonly importacion: ImportacionProductosService) {}

  // GET /api/productos/importar/plantilla            -> plantilla vacía (con un ejemplo)
  // GET /api/productos/importar/plantilla?productos=1 -> con los productos actuales, para actualizarlos
  @ApiProduces(XLSX)
  @Get('plantilla')
  async plantilla(@Query('productos') productos: string | undefined, @Res() res: Response) {
    const con = productos === '1' || productos === 'true';
    const archivo = await this.importacion.plantilla(con);
    res.set({
      'Content-Type': XLSX,
      'Content-Disposition': `attachment; filename="${con ? 'productos-para-actualizar' : 'plantilla-productos'}.xlsx"`,
      'Cache-Control': 'no-store',
    });
    res.send(archivo);
  }

  // POST /api/productos/importar/revisar -> vista previa: qué se crea, actualiza o tiene errores (no guarda nada)
  @HttpCode(200)
  @Post('revisar')
  revisar(@Req() req: Request) {
    return this.importacion.revisar(req.body);
  }

  // POST /api/productos/importar -> guarda las filas válidas (las que tienen error se omiten)
  @HttpCode(200)
  @Post()
  importar(@Req() req: Request) {
    return this.importacion.importar(req.body);
  }
}
