import { Module } from '@nestjs/common';
import { ProveedoresController } from './proveedores.controller.js';

@Module({ controllers: [ProveedoresController] })
export class ProveedoresModule {}
