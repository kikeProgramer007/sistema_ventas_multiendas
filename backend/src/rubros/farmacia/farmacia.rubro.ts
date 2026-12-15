import { BadRequestException } from '@nestjs/common';
import type { Rubro } from '../contrato.js';
import { farmaciaManifest } from './farmacia.manifest.js';
import { datosFarmacia } from './productos/datos.js';
import { SERVICIOS } from './servicios-iniciales.js';

/** Farmacia: ficha con nombre genérico y laboratorio, lotes con vencimiento y venta por empaque. */
export const farmacia: Rubro = {
  codigo: 'FARMACIA',
  nombre: 'Farmacia',
  etiquetas: { detalle: 'Genérico', fabricante: 'Laboratorio' },
  manifiesto: farmaciaManifest,
  admite: ['sinStock', 'servicios', 'cotizaciones', 'vencimientos', 'empaques'],

  filtrosBusqueda: (q) => [{ farmacia: { nombreGenerico: { contains: q } } }],
  textoRelevancia: (p) => p.farmacia?.nombreGenerico ?? '',
  resumen: (p) => ({ detalle: p.farmacia?.nombreGenerico ?? '', fabricante: p.farmacia?.laboratorio.nombre ?? '' }),

  async validarFicha(db, dto) {
    if (dto.repuesto) throw new BadRequestException('La ficha no corresponde al rubro de la tienda');
    const { laboratorioId } = datosFarmacia(dto);
    if (!(await db.laboratorio.findFirst({ where: { id: laboratorioId, activo: true } })))
      throw new BadRequestException('El laboratorio seleccionado no existe');
  },
  fichaNueva: (dto) => ({ farmacia: { create: datosFarmacia(dto) } }),
  fichaEditada: (dto) => ({ farmacia: { upsert: { create: datosFarmacia(dto), update: datosFarmacia(dto) } } }),
  async guardarFichaImportada(tx, productoId, ficha, idFabricante) {
    const datos = { nombreGenerico: ficha.detalle, laboratorioId: await idFabricante(ficha.fabricante) };
    await tx.productoFarmacia.upsert({ where: { productoId }, create: { productoId, ...datos }, update: datos });
  },

  async datosIniciales(tx) {
    await tx.servicio.createMany({ data: SERVICIOS.map((s) => ({ ...s, precioCentavos: 0 })) });
  },
};
