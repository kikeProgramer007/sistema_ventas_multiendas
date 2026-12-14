import { Module } from '@nestjs/common';
import { RespaldosController } from './respaldos.controller.js';
import { RespaldosService } from './respaldos.service.js';

@Module({ controllers: [RespaldosController], providers: [RespaldosService] })
export class RespaldosModule {}
