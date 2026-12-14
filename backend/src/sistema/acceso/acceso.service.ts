import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../../core/database/prisma.service.js';
import { hayInstaladorColaborador, INSTALADOR_COLABORADOR } from './descargas.js';
import { esLocal, ipPrincipal, ipsDeRed, limpiarIp, origen } from './red.js';

export interface Identidad {
  /** Siempre "farmacia": así el lanzador sabe que encontró este sistema y no otro programa. */
  sistema: 'farmacia';
  /** Identificador único de esta instalación. */
  instalacion: string;
  /** Nombre de la farmacia (para elegir si en la red hay más de una). */
  farmacia: string;
  /** Nombre de la PC servidor: el lanzador lo guarda para encontrarla aunque cambie la IP. */
  equipo: string;
}

export interface EnlaceAcceso {
  farmacia: string;
  /** Dirección para entrar desde otra PC, ej: http://172.30.4.205:3000/ */
  url: string;
  /** Nombre de la PC servidor (el lanzador también lo usa para encontrarla). */
  nombrePc: string;
  puerto: number;
  /** false = solo funciona dentro de la red de la farmacia. */
  publico: boolean;
  /** Enlace para descargar el instalador de colaboradores (null si no está en el servidor). */
  descarga: string | null;
  instalacion: string;
}

@Injectable()
export class AccesoService {
  private instalacion = '';

  constructor(private readonly prisma: PrismaService) {}

  /** Quién es este servidor. Si la base aún no tiene identificador (ej: base de desarrollo), lo crea. */
  async identidad(): Promise<Identidad> {
    const config = await this.prisma.configuracion.findFirst({
      where: { activo: true },
      orderBy: { id: 'asc' },
      select: { id: true, nombre: true, instalacionId: true },
    });
    if (!config) return { sistema: 'farmacia', instalacion: '', farmacia: '', equipo: hostname() };

    if (!config.instalacionId) {
      config.instalacionId = this.instalacion || randomUUID();
      await this.prisma.configuracion.update({ where: { id: config.id }, data: { instalacionId: config.instalacionId } });
    }
    this.instalacion = config.instalacionId;
    return { sistema: 'farmacia', instalacion: config.instalacionId, farmacia: config.nombre, equipo: hostname() };
  }

  /**
   * Dirección para compartir. Se usa la IP por la que llegó esta petición: es la que
   * funciona en esa red (no las de máquinas virtuales o VPN). Si se abrió con "localhost",
   * se elige la IP de red más probable de la PC.
   */
  async enlace(req: Request): Promise<EnlaceAcceso> {
    const { farmacia, instalacion } = await this.identidad();
    const puerto = req.socket.localPort ?? Number(process.env.PORT ?? 3000);
    const redes = ipsDeRed(undefined, await ipPrincipal());

    let base: string;
    let publico = false;
    if (process.env.TRUST_PROXY === 'true') {
      // VPS detrás de Nginx: la dirección es la del dominio (req.protocol ya considera X-Forwarded-Proto).
      base = `${req.protocol}://${req.get('host')}`;
      publico = true;
    } else {
      const local = limpiarIp(req.socket.localAddress);
      const ip = esLocal(local) ? (redes[0]?.ip ?? 'localhost') : local;
      base = origen(ip, puerto);
    }

    return {
      farmacia,
      url: `${base}/`,
      nombrePc: hostname(),
      puerto,
      publico,
      descarga: hayInstaladorColaborador() ? `${base}/descargas/${INSTALADOR_COLABORADOR}` : null,
      instalacion,
    };
  }
}
