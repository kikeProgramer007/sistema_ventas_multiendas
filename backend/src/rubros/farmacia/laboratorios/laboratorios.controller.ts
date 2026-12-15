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
import { RequiereRubro } from '../../../sistema/modulos/modulo.guard.js';
import { laboratorioSchema, type LaboratorioDto } from '../../../comercial/catalogos/catalogos.schemas.js';

// /api/laboratorios
// Listar: cualquier usuario con sesión (lo necesita el formulario de productos).
// Crear, editar y desactivar: permiso "laboratorios" y tienda de Farmacia.
@ApiTags('laboratorios')
@ApiBearerAuth()
@Controller('laboratorios')
export class LaboratoriosController {
  constructor(private readonly prisma: PrismaService) {}

  /** Lista los registros activos con la cantidad de productos activos que los usan. */
  @Get()
  async listar() {
    const registros = await this.prisma.laboratorio.findMany({
      where: { activo: true },
      orderBy: { nombre: 'asc' },
      include: { _count: { select: { productos: { where: { producto: { activo: true } } } } } },
    });
    return registros.map(({ _count, activo: _activo, eliminadoEn: _eliminadoEn, ...registro }) => ({
      ...registro,
      productos: _count.productos,
    }));
  }

  @RequiereRubro('FARMACIA')
  @RequierePermiso('laboratorios')
  @Post()
  crear(@Body({ schema: laboratorioSchema }) data: LaboratorioDto) {
    return this.prisma.laboratorio.create({ data });
  }

  @RequiereRubro('FARMACIA')
  @RequierePermiso('laboratorios')
  @Patch(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body({ schema: laboratorioSchema }) data: LaboratorioDto) {
    await this.buscarActivo(id);
    return this.prisma.laboratorio.update({ where: { id }, data });
  }

  /** Desactiva el registro. No se permite si todavía hay productos activos que lo usan. */
  @RequiereRubro('FARMACIA')
  @RequierePermiso('laboratorios')
  @Delete(':id')
  async desactivar(@Param('id', ParseIntPipe) id: number) {
    await this.buscarActivo(id);
    const enUso = await this.prisma.producto.count({ where: { farmacia: { laboratorioId: id }, activo: true } });
    if (enUso > 0) {
      throw new ConflictException(
        `No se puede eliminar: ${enUso} producto(s) activo(s) usan este laboratorio. Cámbialos primero.`,
      );
    }
    await this.prisma.laboratorio.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActivo(id: number) {
    const registro = await this.prisma.laboratorio.findFirst({ where: { id, activo: true } });
    if (!registro) throw new NotFoundException('Registro no encontrado');
    return registro;
  }
}
