import { Global, Module } from '@nestjs/common';
import { ConfiguracionModule } from '../../sistema/configuracion/configuracion.module.js';
import { ExportacionService } from './exportacion.service.js';
import { CatalogosExportarController } from './catalogos-exportar.controller.js';

/** Exportación a PDF y Excel de los listados (disponible en todos los módulos). */
@Global()
@Module({
  imports: [ConfiguracionModule],
  controllers: [CatalogosExportarController],
  providers: [ExportacionService],
  exports: [ExportacionService],
})
export class ExportacionModule {}
