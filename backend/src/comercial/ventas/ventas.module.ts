import { Module } from '@nestjs/common';
import { VentasController } from './ventas.controller.js';
import { VentasService } from './ventas.service.js';
import { TicketService } from './ticket.service.js';
import { ConfiguracionModule } from '../../sistema/configuracion/configuracion.module.js';


@Module({
  imports: [ConfiguracionModule],
  controllers: [VentasController],
  providers: [VentasService, TicketService],
  exports: [VentasService],
})
export class VentasModule {}
