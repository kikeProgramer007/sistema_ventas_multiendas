import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Rubro } from '../contrato.js';
import { repuestosManifest } from './repuestos.manifest.js';
import { filtroRepuesto } from './productos/busqueda.js';
import { datosRepuesto, listaCodigos } from './productos/datos.js';
import { ampliarBusquedaRepuestos } from './productos/mostrador.js';
import { catalogoRepuestos } from './productos/catalogo.js';

/**
 * Repuestos: ficha con código de producto (columna `parte`), OEM, marca, ubicación, medidas, descripción del
 * artículo, códigos de referencia y compatibilidad vehicular. El código de tienda es producto.codigo.
 */
export const repuestos: Rubro = {
  codigo: 'REPUESTOS',
  nombre: 'Venta de repuestos',
  etiquetas: { detalle: 'Código de producto', fabricante: 'Marca' },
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

  codigosTarjeta: (p) =>
    p.repuesto
      ? [
          ...(p.repuesto.parte ? [{ etiqueta: 'PROD', valor: p.repuesto.parte }] : []),
          ...(p.repuesto.oem ? [{ etiqueta: 'OEM', valor: p.repuesto.oem }] : []),
          ...p.repuesto.referencias.map((r) => ({ etiqueta: 'REF', valor: r.codigo })),
        ]
      : [],

  filtroFabricantes: (ids) => ({ repuesto: { marcaId: { in: ids } } }),
  nombresFabricantes: (db, ids) => db.marca.findMany({ where: { id: { in: ids } }, select: { nombre: true }, orderBy: { nombre: 'asc' } }),

  importacion: {
    codigo: {
      titulo: 'Código de tienda',
      nota: 'Código interno de la tienda (ej. 0003). Si ya existe, el producto se ACTUALIZA.',
    },
    detalle: { titulo: 'Código de producto', alias: ['Número de parte'], nota: 'Opcional. Código de la pieza (ej. FJK-Q1). No puede repetirse.' },
    extras: [
      { clave: 'oem', titulo: 'Código OEM', ancho: 16, maximo: 500, nota: 'Opcional. Código del fabricante original.' },
      {
        clave: 'referencias',
        titulo: 'Código de referencia',
        alias: ['Códigos equivalentes'],
        ancho: 28,
        maximo: 1000,
        nota: 'Opcional. Códigos alternativos separados por comas (ej. A76060, DSC6978, 550247). El guion es parte del código.',
      },
      { clave: 'medidas', titulo: 'Medidas internas', ancho: 20, maximo: 200, nota: 'Opcional (ej. DIAMETRO 127 MM.).' },
      { clave: 'articulo', titulo: 'Descripción del artículo', ancho: 40, maximo: 2000, nota: 'Opcional. Descripción larga de la pieza.' },
    ],
    fabricante: { titulo: 'Marca', nota: 'Marca del repuesto', obligatorio: false, lista: 'Marcas', catalogado: false },
    fabricantes: (db) => db.marca.findMany({ orderBy: { nombre: 'asc' }, select: { nombre: true } }),
    fichaActual: (p) => ({
      detalle: p.repuesto?.parte ?? '',
      fabricante: p.repuesto?.marca?.nombre ?? '',
      extras: {
        oem: p.repuesto?.oem ?? '',
        referencias: p.repuesto?.referencias.map((r) => r.codigo).join(', ') ?? '',
        medidas: p.repuesto?.medidas ?? '',
        articulo: p.repuesto?.articulo ?? '',
      },
    }),
    ejemplo: () => ({
      codigo: '0001',
      nombreGenerico: 'FJK-Q1',
      descripcion: 'Filtro de aceite (EJEMPLO: borra esta fila)',
      tipo: 'Filtros',
      presentacion: 'Pieza',
      precioCompra: 80,
      precio: 110,
      stockMinimo: 2,
    }),
    ayudaCatalogos: 'Selecciona tipo, presentación y marca de las listas o ingresa valores nuevos.',
  },

  async validarFicha(db, dto, idActual) {
    if (!dto.repuesto) throw new BadRequestException('La ficha no corresponde al rubro de la tienda');
    const parte = dto.repuesto.parte;
    if (!parte) return;
    // Solo si cambia: una ficha antigua con el código repetido se puede seguir editando.
    if (idActual !== undefined) {
      const antes = await db.productoRepuesto.findUnique({ where: { productoId: idActual }, select: { parte: true } });
      if (antes?.parte === parte) return;
    }
    const otro = await db.productoRepuesto.findFirst({
      where: { parte, producto: { activo: true }, ...(idActual !== undefined ? { productoId: { not: idActual } } : {}) },
      select: { producto: { select: { codigo: true, descripcion: true } } },
    });
    if (otro)
      throw new ConflictException(`El código de producto ${parte} ya lo usa ${otro.producto.descripcion} (${otro.producto.codigo})`);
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
    const extras = ficha.extras ?? {};
    const datos = {
      marcaId,
      parte: ficha.detalle,
      oem: extras.oem ?? '',
      medidas: extras.medidas ?? '',
      articulo: extras.articulo ?? '',
    };
    const referencias = listaCodigos(extras.referencias ?? '').map((codigo) => ({ codigo }));
    await tx.productoRepuesto.upsert({
      where: { productoId },
      create: { productoId, ...datos, procedencia: '', referencias: { create: referencias } },
      update: { ...datos, referencias: { deleteMany: {}, create: referencias } },
    });
  },

  async datosIniciales(tx) {
    await tx.presentacion.create({ data: { nombre: 'Pieza', nombreCorto: 'ud.' } });
    await tx.tipo.createMany({ data: ['Filtros', 'Motor', 'Frenos', 'Suspensión', 'Otros'].map((nombre) => ({ nombre })) });
  },
};
