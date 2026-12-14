import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, NotFoundException, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../core/database/prisma.service.js';
import { RequierePermiso } from '../../core/auth/auth.decorators.js';

const proveedorSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
  nit: z.string().trim().max(20, 'Máximo 20 caracteres').optional().default(''),
  telefono: z.string().trim().max(30, 'Máximo 30 caracteres').regex(/^[0-9+\-\s()]*$/, 'Solo números, espacios y + - ( )').optional().default(''),
  direccion: z.string().trim().max(200, 'Máximo 200 caracteres').optional().default(''),
});
type ProveedorDto = z.infer<typeof proveedorSchema>;

const campos = { id: true, nombre: true, nit: true, telefono: true, direccion: true } as const;

// /api/proveedores
// Listar: cualquier usuario con sesión. Crear, editar y desactivar: permiso "compras"
// (así el vendedor puede registrar un proveedor nuevo en una compra de emergencia).
@ApiTags('proveedores')
@ApiBearerAuth()
@Controller('proveedores')
export class ProveedoresController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listar() {
    const proveedores = await this.prisma.proveedor.findMany({
      where: { activo: true },
      orderBy: { nombre: 'asc' },
      select: { ...campos, _count: { select: { compras: { where: { anulada: false } } } } },
    });
    return proveedores.map(({ _count, ...p }) => ({ ...p, compras: _count.compras }));
  }

  @RequierePermiso('compras')
  @Post()
  crear(@Body({ schema: proveedorSchema }) dto: ProveedorDto) {
    return this.prisma.proveedor.create({ data: dto, select: campos });
  }

  @RequierePermiso('compras')
  @Patch(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body({ schema: proveedorSchema }) dto: ProveedorDto) {
    await this.buscarActivo(id);
    return this.prisma.proveedor.update({ where: { id }, data: dto, select: campos });
  }

  // Las compras anteriores conservan su proveedor; por eso siempre se puede desactivar.
  @RequierePermiso('compras')
  @Delete(':id')
  async desactivar(@Param('id', ParseIntPipe) id: number) {
    await this.buscarActivo(id);
    await this.prisma.proveedor.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActivo(id: number) {
    const proveedor = await this.prisma.proveedor.findFirst({ where: { id, activo: true } });
    if (!proveedor) throw new NotFoundException('Proveedor no encontrado');
    return proveedor;
  }
}
