import { Module } from '@nestjs/common';
import { AccesoController } from './acceso.controller.js';
import { AccesoService } from './acceso.service.js';

@Module({ controllers: [AccesoController], providers: [AccesoService], exports: [AccesoService] })
export class AccesoModule {}
