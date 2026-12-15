import { BadRequestException } from '@nestjs/common';
import type { Rubro } from '../contrato.js';
import { repuestosManifest } from './repuestos.manifest.js';
import { filtroRepuesto } from './productos/busqueda.js';
import { datosRepuesto } from './productos/datos.js';
import { ampliarBusquedaRepuestos } from './productos/mostrador.js';
import { catalogoRepuestos } from './productos/catalogo.js';

/** Repuestos: ficha con parte, OEM, marca, ubicación, códigos equivalentes y compatibilidad vehicular. */
export const repuestos: Rubro = {
  codigo: 'REPUESTOS',
  nombre: 'Venta de repuestos',
  etiquetas: { detalle: 'Parte', fabricante: 'Marca' },
  manifiesto: repuestosManifest,
  admite: ['sinStock', 'vehiculos', 'servicios', 'cotizaciones', 'vencimientos', 'empaques'],

  filtrosBusqueda: (q) => [filtroRepuesto(q)],
  ampliarBusqueda: ampliarBusquedaRepuestos,
  catalogo: catalogoRepuestos,
  textoRelevancia: (p) => [p.repuesto?.parte, p.repuesto?.oem].filter(Boolean).join(' '),
  resumen: (p) => ({
    detalle: p.repuesto ? [p.repuesto.parte, p.repuesto.oem, p.repuesto.ubicacion?.nombre].filter(Boolean).join(' · ') : '',
    fabricante: p.repuesto?.marca?.nombre ?? '',
  }),

  filtroFabricantes: (ids) => ({ repuesto: { marcaId: { in: ids } } }),
  nombresFabricantes: (db, ids) => db.marca.findMany({ where: { id: { in: ids } }, select: { nombre: true }, orderBy: { nombre: 'asc' } }),

  importacion: {
    detalle: { titulo: 'Número de parte', nota: 'Referencia del fabricante' },
    fabricante: { titulo: 'Marca', nota: 'Marca del repuesto', obligatorio: false, lista: 'Marcas', catalogado: false },
    fabricantes: (db) => db.marca.findMany({ orderBy: { nombre: 'asc' }, select: { nombre: true } }),
    fichaActual: (p) => ({ detalle: p.repuesto?.parte ?? '', fabricante: p.repuesto?.marca?.nombre ?? '' }),
    ejemplo: () => ({
      codigo: 'REP-001',
      descripcion: 'Filtro de aceite (EJEMPLO: borra esta fila)',
      tipo: 'Filtros',
      presentacion: 'Pieza',
      precioCompra: 80,
      precio: 110,
      stockMinimo: 2,
    }),
    ayudaCatalogos: 'Selecciona tipo, presentación y marca de las listas o ingresa valores nuevos.',
  },

  async validarFicha(_db, dto) {
    if (!dto.repuesto) throw new BadRequestException('La ficha no corresponde al rubro de la tienda');
  },
  fichaNueva: (dto, opciones) => ({ repuesto: { create: datosRepuesto(dto.repuesto!, false, opciones.vehiculos) } }),
  fichaEditada: (dto, opciones) => ({
    repuesto: {
      upsert: {
        create: datosRepuesto(dto.repuesto!, false, opciones.vehiculos),
        update: datosRepuesto(dto.repuesto!, true, opciones.vehiculos),
      },
    },
  }),
  async guardarFichaImportada(tx, productoId, ficha) {
    const marcaId = ficha.fabricante
      ? (await tx.marca.upsert({ where: { nombre: ficha.fabricante }, create: { nombre: ficha.fabricante }, update: {} })).id
      : null;
    const datos = { marcaId, parte: ficha.detalle };
    await tx.productoRepuesto.upsert({
      where: { productoId },
      create: { productoId, ...datos, oem: '', procedencia: '' },
      update: datos,
    });
  },

  async datosIniciales(tx) {
    await tx.presentacion.create({ data: { nombre: 'Pieza', nombreCorto: 'ud.' } });
    await tx.tipo.createMany({ data: ['Filtros', 'Motor', 'Frenos', 'Suspensión', 'Otros'].map((nombre) => ({ nombre })) });
  },
};
