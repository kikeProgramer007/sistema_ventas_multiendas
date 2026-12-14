import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, NotFoundException, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { RequierePermiso } from '../../core/auth/auth.decorators.js';
import { categoriaGastoSchema, type CategoriaGastoDto } from './gastos.schemas.js';

// /api/categorias-gasto
// Listar: cualquier usuario con sesión. Crear, editar y eliminar: permiso "gastos".
// Eliminar no borra los gastos: siguen mostrando su categoría.
@ApiTags('gastos')
@ApiBearerAuth()
@Controller('categorias-gasto')
export class CategoriasGastoController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listar() {
    const categorias = await this.prisma.categoriaGasto.findMany({
      where: { activo: true },
      orderBy: { nombre: 'asc' },
      include: { _count: { select: { gastos: { where: { anulado: false } } } } },
    });
    return categorias.map((c) => ({ id: c.id, nombre: c.nombre, gastos: c._count.gastos }));
  }

  @RequierePermiso('gastos')
  @Post()
  crear(@Body({ schema: categoriaGastoSchema }) dto: CategoriaGastoDto) {
    return this.prisma.categoriaGasto.create({ data: dto, select: { id: true, nombre: true } });
  }

  @RequierePermiso('gastos')
  @Patch(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body({ schema: categoriaGastoSchema }) dto: CategoriaGastoDto) {
    await this.buscarActiva(id);
    return this.prisma.categoriaGasto.update({ where: { id }, data: dto, select: { id: true, nombre: true } });
  }

  @RequierePermiso('gastos')
  @Delete(':id')
  async desactivar(@Param('id', ParseIntPipe) id: number) {
    await this.buscarActiva(id);
    await this.prisma.categoriaGasto.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActiva(id: number) {
    const c = await this.prisma.categoriaGasto.findFirst({ where: { id, activo: true } });
    if (!c) throw new NotFoundException('Categoría no encontrada');
    return c;
  }
}
