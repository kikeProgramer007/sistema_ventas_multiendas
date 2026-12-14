import { Module } from '@nestjs/common';
import { TiposController } from './tipos.controller.js';
import { PresentacionesController } from '../../rubros/farmacia/presentaciones/presentaciones.controller.js';
import { LaboratoriosController } from '../../rubros/farmacia/laboratorios/laboratorios.controller.js';

@Module({
  controllers: [TiposController, PresentacionesController, LaboratoriosController],
})
export class CatalogosModule {}
