import { Injectable, UseGuards, mixin } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { CodigoRubro } from '../../rubros/index.js';
import { exigirModulo, exigirRubro, type Modulo } from '../rubros/perfil.js';

/** La ruta responde solo si el módulo está habilitado en la tienda (opcion_tienda). */
export function RequiereModulo(codigo: Modulo) {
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

/** La ruta responde solo en tiendas de ese rubro. */
export function RequiereRubro(codigo: CodigoRubro) {
  @Injectable()
  class RubroGuard {
    constructor(private readonly db: PrismaService) {}
    async canActivate() {
      await exigirRubro(this.db, codigo);
      return true;
    }
  }
  return UseGuards(mixin(RubroGuard));
}
