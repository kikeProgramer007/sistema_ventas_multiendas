import { FarmaciaModule } from './farmacia/farmacia.module.js';
import { VehiculosModule } from './repuestos/vehiculos/vehiculos.module.js';

/**
 * Módulos de Nest (controladores) propios de cada rubro. Solo los importa AppModule.
 * Está separado de rubros/index.ts para que el contrato no dependa de los controladores
 * (que a su vez usan los guards de sistema/) y no se formen importaciones circulares.
 * Cada controlador se protege con @RequiereRubro o @RequiereModulo.
 */
export const MODULOS_RUBROS = [FarmaciaModule, VehiculosModule];
