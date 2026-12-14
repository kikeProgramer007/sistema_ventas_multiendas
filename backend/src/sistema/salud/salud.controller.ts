import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Publico } from '../../core/auth/auth.decorators.js';
import { AccesoService } from '../acceso/acceso.service.js';

const INICIO = Date.now();

/**
 * GET /api/salud — para que el servicio de Windows, Nginx o un monitor
 * sepan si el sistema está vivo y la base responde. No requiere sesión.
 *
 * También dice quién es este servidor (sistema, instalación y nombre de la farmacia):
 * el lanzador de colaboradores lo usa para encontrar a SU servidor en la red.
 * No expone datos de ventas, usuarios ni inventario.
 */
@ApiTags('salud')
@Controller('salud')
export class SaludController {
  constructor(private readonly acceso: AccesoService) {}

  @Publico()
  @Get()
  async revisar() {
    let identidad;
    try {
      identidad = await this.acceso.identidad(); // también comprueba que la base responda
    } catch {
      throw new ServiceUnavailableException({ estado: 'error', baseDeDatos: 'sin respuesta' });
    }
    return {
      estado: 'ok',
      baseDeDatos: 'ok',
      ...identidad,
      activoDesdeSegundos: Math.round((Date.now() - INICIO) / 1000),
    };
  }
}
