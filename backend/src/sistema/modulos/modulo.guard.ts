import { Injectable, UseGuards, mixin } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { exigirModulo } from '../rubros/perfil.js';

export function RequiereModulo(codigo: 'servicios' | 'cotizaciones' | 'vehiculos') {
  @Injectable()
  class ModuloGuard {
    constructor(private readonly db: PrismaService) {}
    async canActivate() {
      await exigirModulo(this.db, codigo);
      return true;
    }
  }
  return UseGuards(mixin(ModuloGuard));
}
