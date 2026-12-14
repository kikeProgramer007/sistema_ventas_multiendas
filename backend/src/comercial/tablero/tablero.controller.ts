import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Query } from '@nestjs/common';
import { RequierePermiso, UsuarioActual } from '../../core/auth/auth.decorators.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { TableroService, tableroVentasSchema, type TableroVentasQuery } from './tablero.service.js';

// /api/tablero  (gráficos del inicio)
// Quien vende ve el flujo de su caja; con permiso "ventas" (o "arqueo"), todas las cajas y otros períodos.
@ApiTags('tablero')
@ApiBearerAuth()
@Controller('tablero')
export class TableroController {
  constructor(private readonly tablero: TableroService) {}

  @RequierePermiso('ventas', 'nueva_venta', 'arqueo')
  @Get('ventas')
  ventas(@Query({ schema: tableroVentasSchema }) query: TableroVentasQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.tablero.ventas(query, usuario);
  }
}
