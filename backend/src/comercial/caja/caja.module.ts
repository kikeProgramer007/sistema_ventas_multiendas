import { Module } from '@nestjs/common';
import { CajaController } from './caja.controller.js';
import { CajaService } from './caja.service.js';
import { CajaPdfService } from './caja-pdf.service.js';
import { TurnosService } from './turnos.service.js';
import { TicketCajaService } from './ticket-caja.service.js';
import { ConfiguracionModule } from '../../sistema/configuracion/configuracion.module.js';

@Module({ imports: [ConfiguracionModule], controllers: [CajaController], providers: [CajaService, CajaPdfService, TurnosService, TicketCajaService] })
export class CajaModule {}
