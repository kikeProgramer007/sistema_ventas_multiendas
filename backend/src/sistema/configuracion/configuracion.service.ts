import { BadRequestException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { bytesExcedidos } from '../../shared/utilidades/leer-archivo.js';
import type { ConfiguracionDto } from './configuracion.schemas.js';

const campos = { nombre: true, telefono: true, email: true, direccion: true, diasPorVencer: true, pieTicket: true, cajaDiaAnterior: true, horasAvisoCaja: true, comprasDescuentanCaja: true } as const;
const PREDETERMINADA = { nombre: 'Mi Farmacia', telefono: '', email: '', direccion: '', diasPorVencer: 60, pieTicket: '¡Gracias por su compra!', cajaDiaAnterior: 'avisar', horasAvisoCaja: 12, comprasDescuentanCaja: false };

/** El logo llega reducido desde el navegador; este límite es solo de seguridad. */
export const MAXIMO_LOGO = 2 * 1024 * 1024;

/** URL pública del logo (null si no hay). La versión evita que el navegador muestre el anterior. */
const urlLogo = (version: number | null | undefined) => (version ? `/api/configuracion/logo?v=${version}` : null);

// La farmacia tiene un único registro de configuración y, aparte, su logo.
@Injectable()
export class ConfiguracionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
  ) {}

  async obtener() {
    const [config, logo] = await Promise.all([
      this.prisma.configuracion.findFirst({ where: { activo: true }, orderBy: { id: 'asc' }, select: campos }),
      this.prisma.configuracionLogo.findUnique({ where: { id: 1 }, select: { version: true } }),
    ]);
    return { ...(config ?? PREDETERMINADA), logo: urlLogo(logo?.version) };
  }

  /** Lo que se muestra antes de iniciar sesión (pantalla de ingreso): solo nombre y logo. */
  async marca() {
    const { nombre, logo } = await this.obtener();
    return { nombre, logo };
  }

  /** Días de anticipación para avisar que un lote vence. */
  async diasPorVencer(): Promise<number> {
    return (await this.obtener()).diasPorVencer;
  }

  async guardar(dto: ConfiguracionDto) {
    const actual = await this.prisma.configuracion.findFirst({ where: { activo: true }, orderBy: { id: 'asc' } });
    if (actual) await this.prisma.configuracion.update({ where: { id: actual.id }, data: dto });
    else await this.prisma.configuracion.create({ data: dto });
    this.eventos.emitir('configuracion:actualizada', {});
    return this.obtener();
  }

  async guardarLogo(cuerpo: unknown) {
    const excedido = bytesExcedidos(cuerpo);
    if (excedido !== null) throw new PayloadTooLargeException(`El logo pesa ${(excedido / 1_048_576).toFixed(1)} MB. El máximo es 2 MB.`);
    if (!Buffer.isBuffer(cuerpo) || cuerpo.length === 0) throw new BadRequestException('Elige una imagen PNG o JPG.');
    const tipo = tipoDeImagen(cuerpo);
    if (!tipo) throw new BadRequestException('El archivo no es una imagen PNG o JPG válida.');

    const datos = { tipo, tamano: cuerpo.length, datos: new Uint8Array(cuerpo), actualizadoEn: new Date() };
    await this.prisma.configuracionLogo.upsert({
      where: { id: 1 },
      create: { id: 1, ...datos },
      update: { ...datos, version: { increment: 1 } },
    });
    this.eventos.emitir('configuracion:actualizada', {});
    return this.obtener();
  }

  async quitarLogo() {
    await this.prisma.configuracionLogo.deleteMany({ where: { id: 1 } });
    this.eventos.emitir('configuracion:actualizada', {});
    return this.obtener();
  }

  /** El archivo del logo, o null si no hay (el ticket se imprime sin logo). */
  async logo(): Promise<{ tipo: string; datos: Buffer } | null> {
    const logo = await this.prisma.configuracionLogo.findUnique({ where: { id: 1 }, select: { tipo: true, datos: true } });
    return logo ? { tipo: logo.tipo, datos: Buffer.from(logo.datos) } : null;
  }

  async archivoLogo() {
    const logo = await this.logo();
    if (!logo) throw new NotFoundException('La empresa no tiene logo');
    return logo;
  }
}

/** Reconoce el formato por su contenido (no por el nombre del archivo). PNG y JPG: los que imprime el ticket. */
function tipoDeImagen(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.toString('hex', 0, 8) === '89504e470d0a1a0a') return 'image/png';
  return null;
}
