import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Controller, Delete, Get, Param, ParseIntPipe, Put, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Publico, RequierePermiso } from '../../core/auth/auth.decorators.js';
import { ProductoImagenService } from './producto-imagen.service.js';

// /api/productos/:id/imagen
// Ver: público (se muestra con un <img> normal; la URL trae ?v=… y se guarda en caché).
// Subir o quitar: permiso "productos".
@ApiTags('productos')
@ApiBearerAuth()
@Controller('productos')
export class ProductoImagenController {
  constructor(private readonly imagenes: ProductoImagenService) {}

  @Publico()
  @Get(':id/imagen')
  async ver(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const { tipo, datos } = await this.imagenes.obtener(id);
    res.set({ 'Content-Type': tipo, 'Content-Length': String(datos.length), 'Cache-Control': 'public, max-age=31536000, immutable' });
    res.send(datos);
  }

  // PUT /api/productos/5/imagen   Content-Type: application/octet-stream, cuerpo = la imagen
  @RequierePermiso('productos')
  @Put(':id/imagen')
  guardar(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.imagenes.guardar(id, req.body);
  }

  @RequierePermiso('productos')
  @Delete(':id/imagen')
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.imagenes.eliminar(id);
  }
}
