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

  filtroFabricantes: (ids) => ({ farmacia: { laboratorioId: { in: ids } } }),
  nombresFabricantes: (db, ids) => db.laboratorio.findMany({ where: { id: { in: ids } }, select: { nombre: true }, orderBy: { nombre: 'asc' } }),

  importacion: {
    detalle: { titulo: 'Nombre genérico', nota: 'Opcional. Principio activo (ej: Ibuprofeno para Mebidox). También se busca por este nombre.' },
    fabricante: { titulo: 'Laboratorio', nota: 'Elige de la lista o escribe uno nuevo (se crea solo).', obligatorio: true, lista: 'Laboratorios', catalogado: true },
    fabricantes: (db) => db.laboratorio.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' }, select: { nombre: true } }),
    fichaActual: (p) => ({ detalle: p.farmacia?.nombreGenerico ?? '', fabricante: p.farmacia?.laboratorio.nombre ?? '' }),
    ejemplo: (c) => ({
      codigo: '7750001000017',
      descripcion: 'Paracetamol 500 mg (EJEMPLO: borra esta fila)',
      nombreGenerico: 'Paracetamol',
      tipo: c.tipo ?? 'Analgésico',
      presentacion: c.presentacion ?? 'Tableta',
      laboratorio: c.fabricante ?? 'Genérico',
      precioCompra: 0.2,
      precio: 0.5,
      stockMinimo: 10,
      empaque: 'Tira',
      unidadesPorTira: 12,
      precioTira: 5,
      cantidad: 100,
    }),
    ayudaCatalogos: 'Tipo, Presentación y Laboratorio: elige de la lista o escribe uno nuevo; se crea automáticamente.',
  },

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
