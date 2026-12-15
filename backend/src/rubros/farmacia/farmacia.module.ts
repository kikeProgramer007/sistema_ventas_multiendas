import { Module } from '@nestjs/common';
import { LaboratoriosController } from './laboratorios/laboratorios.controller.js';

/** Controladores propios de Farmacia. */
@Module({ controllers: [LaboratoriosController] })
export class FarmaciaModule {}
