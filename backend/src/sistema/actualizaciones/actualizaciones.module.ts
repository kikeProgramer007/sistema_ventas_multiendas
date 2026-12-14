import { Module } from '@nestjs/common';
import { ActualizacionesController } from './actualizaciones.controller.js';
import { ActualizacionesService } from './actualizaciones.service.js';

@Module({ controllers: [ActualizacionesController], providers: [ActualizacionesService] })
export class ActualizacionesModule {}
