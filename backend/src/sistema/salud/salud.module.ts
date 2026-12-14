import { Module } from '@nestjs/common';
import { AccesoModule } from '../acceso/acceso.module.js';
import { SaludController } from './salud.controller.js';

@Module({ imports: [AccesoModule], controllers: [SaludController] })
export class SaludModule {}
