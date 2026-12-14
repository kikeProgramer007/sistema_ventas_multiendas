import { Module } from '@nestjs/common';
import { IngresosController } from './ingresos.controller.js';
import { CategoriasIngresoController } from './categorias-ingreso.controller.js';
import { IngresosService } from './ingresos.service.js';

@Module({ controllers: [CategoriasIngresoController, IngresosController], providers: [IngresosService], exports: [IngresosService] })
export class IngresosModule {}
