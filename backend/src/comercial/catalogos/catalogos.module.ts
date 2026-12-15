import { Module } from '@nestjs/common';
import { TiposController } from './tipos.controller.js';
import { PresentacionesController } from './presentaciones.controller.js';

// Catálogos comunes a todos los rubros. Los propios de un rubro (ej. laboratorios) están en src/rubros.
@Module({
  controllers: [TiposController, PresentacionesController],
})
export class CatalogosModule {}
