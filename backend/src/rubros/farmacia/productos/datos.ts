import type { ProductoDto } from '../../../comercial/productos/productos.schemas.js';
import { BadRequestException } from '@nestjs/common';
export function datosFarmacia(dto: ProductoDto) {
  if (!dto.laboratorioId) throw new BadRequestException('Selecciona el laboratorio');
  return { laboratorioId: dto.laboratorioId, nombreGenerico: dto.nombreGenerico };
}
