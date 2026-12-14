import { Module } from '@nestjs/common';
import { CierresService } from './cierres.service.js';
import { ReportesController } from './reportes.controller.js';
import { ReportesService } from './reportes.service.js';
import { ReportesPdfService } from './reportes-pdf.service.js';
import { ReportesExcelService } from './reportes-excel.service.js';
import { ProductosVendidosService } from './productos-vendidos.service.js';
import { DetalleVentasService } from './detalle-ventas.service.js';
import { ConfiguracionModule } from '../../sistema/configuracion/configuracion.module.js';

@Module({
  imports: [ConfiguracionModule],
  controllers: [ReportesController],
  providers: [CierresService, ReportesService, ReportesPdfService, ReportesExcelService, ProductosVendidosService, DetalleVentasService],
})
export class ReportesModule {}
