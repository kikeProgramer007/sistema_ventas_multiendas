import { BadRequestException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { bytesExcedidos } from '../../shared/utilidades/leer-archivo.js';

/** Las fotos llegan reducidas desde el navegador; este límite es solo de seguridad. */
export const MAXIMO_IMAGEN = 3 * 1024 * 1024;

/** URL pública de la foto (null si no tiene). La versión evita que el navegador muestre la anterior. */
export function urlImagen(productoId: number, version: number | null): string | null {
  return version ? `/api/productos/${productoId}/imagen?v=${version}` : null;
}

@Injectable()
export class ProductoImagenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
  ) {}

  async guardar(productoId: number, cuerpo: unknown) {
    const excedido = bytesExcedidos(cuerpo);
    if (excedido !== null) throw new PayloadTooLargeException(`La imagen pesa ${(excedido / 1_048_576).toFixed(1)} MB. El máximo es 3 MB.`);
    if (!Buffer.isBuffer(cuerpo) || cuerpo.length === 0) throw new BadRequestException('Elige una imagen JPG, PNG o WEBP.');
    const tipo = tipoDeImagen(cuerpo);
    if (!tipo) throw new BadRequestException('El archivo no es una imagen JPG, PNG o WEBP válida.');

    const producto = await this.prisma.producto.findFirst({ where: { id: productoId, activo: true }, select: { imagenVersion: true } });
    if (!producto) throw new NotFoundException('Producto no encontrado');

    const version = (producto.imagenVersion ?? 0) + 1;
    const datos = { tipo, tamano: cuerpo.length, datos: new Uint8Array(cuerpo), actualizadoEn: new Date() };
    await this.prisma.$transaction([
      this.prisma.productoImagen.upsert({ where: { productoId }, create: { productoId, ...datos }, update: datos }),
      this.prisma.producto.update({ where: { id: productoId }, data: { imagenVersion: version } }),
    ]);
    this.eventos.emitir('productos:actualizados', { ids: [productoId], motivo: 'edicion' });
    return { imagen: urlImagen(productoId, version) };
  }

  async eliminar(productoId: number) {
    const producto = await this.prisma.producto.findFirst({ where: { id: productoId, activo: true }, select: { id: true } });
    if (!producto) throw new NotFoundException('Producto no encontrado');
    await this.prisma.$transaction([
      this.prisma.productoImagen.deleteMany({ where: { productoId } }),
      this.prisma.producto.update({ where: { id: productoId }, data: { imagenVersion: null } }),
    ]);
    this.eventos.emitir('productos:actualizados', { ids: [productoId], motivo: 'edicion' });
    return { imagen: null };
  }

  async obtener(productoId: number) {
    const imagen = await this.prisma.productoImagen.findUnique({ where: { productoId }, select: { tipo: true, datos: true } });
    if (!imagen) throw new NotFoundException('El producto no tiene foto');
    return { tipo: imagen.tipo, datos: Buffer.from(imagen.datos) };
  }
}

/** Reconoce el formato por su contenido (no por el nombre del archivo). */
function tipoDeImagen(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.toString('hex', 0, 8) === '89504e470d0a1a0a') return 'image/png';
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
