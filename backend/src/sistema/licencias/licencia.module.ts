import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccesoModule } from '../acceso/acceso.module.js';
import { LicenciaController } from './licencia.controller.js';
import { LicenciaGuard } from '../../core/guards/licencia.guard.js';
import { LicenciaService } from './licencia.service.js';

@Global()
@Module({
  imports: [AccesoModule],
  controllers: [LicenciaController],
  providers: [LicenciaService, { provide: APP_GUARD, useClass: LicenciaGuard }],
  exports: [LicenciaService],
})
export class LicenciaModule {}
