import { Module } from '@nestjs/common';
import { TiendaController } from './tienda.controller.js';
import { TiendaService } from './tienda.service.js';
@Module({ controllers: [TiendaController], providers: [TiendaService] })
export class TiendaModule {}
