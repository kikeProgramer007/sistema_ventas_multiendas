import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { RequierePermiso } from '../../../core/auth/auth.decorators.js';
import { presentacionSchema, type PresentacionDto } from '../../../comercial/catalogos/catalogos.schemas.js';

// /api/presentaciones
// Listar: cualquier usuario con sesión (lo necesita el formulario de productos).
// Crear, editar y desactivar: permiso "presentacion".
@ApiTags('presentaciones')
@ApiBearerAuth()
@Controller('presentaciones')
export class PresentacionesController {
  constructor(private readonly prisma: PrismaService) {}

  /** Lista los registros activos con la cantidad de productos activos que los usan. */
  @Get()
  async listar() {
    const registros = await this.prisma.presentacion.findMany({
      where: { activo: true },
      orderBy: { nombre: 'asc' },
      include: { _count: { select: { productos: { where: { activo: true } } } } },
    });
    return registros.map(({ _count, activo: _activo, eliminadoEn: _eliminadoEn, ...registro }) => ({
      ...registro,
      productos: _count.productos,
    }));
  }

  @RequierePermiso('presentacion')
  @Post()
  crear(@Body({ schema: presentacionSchema }) data: PresentacionDto) {
    return this.prisma.presentacion.create({ data });
  }

  @RequierePermiso('presentacion')
  @Patch(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body({ schema: presentacionSchema }) data: PresentacionDto) {
    await this.buscarActivo(id);
    return this.prisma.presentacion.update({ where: { id }, data });
  }

  /** Desactiva el registro. No se permite si todavía hay productos activos que lo usan. */
  @RequierePermiso('presentacion')
  @Delete(':id')
  async desactivar(@Param('id', ParseIntPipe) id: number) {
    await this.buscarActivo(id);
    const enUso = await this.prisma.producto.count({ where: { presentacionId: id, activo: true } });
    if (enUso > 0) {
      throw new ConflictException(
        `No se puede eliminar: ${enUso} producto(s) activo(s) usan este presentación. Cámbialos primero.`,
      );
    }
    await this.prisma.presentacion.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActivo(id: number) {
    const registro = await this.prisma.presentacion.findFirst({ where: { id, activo: true } });
    if (!registro) throw new NotFoundException('Registro no encontrado');
    return registro;
  }
}
