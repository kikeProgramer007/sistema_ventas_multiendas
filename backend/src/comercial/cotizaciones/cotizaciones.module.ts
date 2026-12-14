import { Module } from '@nestjs/common';
import { VentasModule } from '../ventas/ventas.module.js';
import { CotizacionesController } from './cotizaciones.controller.js';
import { CotizacionesService } from './cotizaciones.service.js';
@Module({ imports: [VentasModule], controllers: [CotizacionesController], providers: [CotizacionesService] })
export class CotizacionesModule {}
