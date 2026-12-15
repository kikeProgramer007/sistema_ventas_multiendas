import type { Prisma } from '../../generated/prisma/client.js';
import { incluirFicha, type Rubro } from '../../rubros/index.js';
import { NotFoundException } from '@nestjs/common';
import { rubroActivo } from '../../sistema/rubros/perfil.js';
import { filtroBusquedaProducto } from '../productos/busqueda.js';
import { urlImagen } from '../productos/producto-imagen.service.js';
import type { CatalogoQuery } from './cotizaciones.types.js';

const ORDEN: Record<
  CatalogoQuery['orden'],
  Prisma.ProductoOrderByWithRelationInput[]
> = {
  nombre: [{ descripcion: 'asc' }, { id: 'asc' }],
  precio: [{ precioCentavos: 'asc' }, { id: 'asc' }],
  precioDesc: [{ precioCentavos: 'desc' }, { id: 'asc' }],
  stock: [{ existencia: 'desc' }, { descripcion: 'asc' }, { id: 'asc' }],
};

/** Opciones de los filtros del catálogo: categorías (tipos) y los filtros propios del rubro. */
export async function filtrosCatalogo(db: Prisma.TransactionClient) {
  const { rubro } = await rubroActivo(db);
  const [categorias, propios] = await Promise.all([
    db.tipo.findMany({
      where: { activo: true, productos: { some: { activo: true } } },
      select: { id: true, nombre: true },
      orderBy: { nombre: 'asc' },
    }),
    rubro.catalogo ? rubro.catalogo.filtros(db) : [],
  ]);
  return { categorias, filtros: propios };
}

/** Página del catálogo con imágenes: productos activos que cumplen todos los filtros. */
export async function paginaCatalogo(
  db: Prisma.TransactionClient,
  query: CatalogoQuery,
) {
  const { rubro } = await rubroActivo(db);
  const textos = Object.fromEntries(
    Object.entries(query).filter(
      (e): e is [string, string] =>
        typeof e[1] === 'string' && e[1].length <= 60,
    ),
  );
  const where: Prisma.ProductoWhereInput = {
    AND: [
      query.q ? filtroBusquedaProducto(query.q, rubro) : { activo: true },
      ...(query.categoria ? [{ tipoId: query.categoria }] : []),
      ...(query.conStock === '1' ? [{ existencia: { gt: 0 } }] : []),
      ...(rubro.catalogo?.condiciones(textos) ?? []),
    ],
  };
  const [total, productos] = await Promise.all([
    db.producto.count({ where }),
    db.producto.findMany({
      where,
      include: {
        presentacion: { select: { nombreCorto: true } },
        tipo: { select: { nombre: true } },
        ...incluirFicha,
      },
      orderBy: ORDEN[query.orden],
      skip: (query.pagina - 1) * query.porPagina,
      take: query.porPagina,
    }),
  ]);
  const datos = productos.map((p) => tarjeta(rubro, p));
  return {
    datos,
    total,
    pagina: query.pagina,
    porPagina: query.porPagina,
    paginas: Math.max(1, Math.ceil(total / query.porPagina)),
  };
}

type ProductoCatalogo = Prisma.ProductoGetPayload<{
  include: {
    presentacion: { select: { nombreCorto: true } };
    tipo: { select: { nombre: true } };
  } & typeof incluirFicha;
}>;
function tarjeta(rubro: Rubro, p: ProductoCatalogo) {
  const { detalle, fabricante } = rubro.resumen(p);
  return {
    id: p.id,
    codigo: p.codigo,
    descripcion: p.descripcion,
    detalle,
    fabricante,
    categoria: p.tipo.nombre,
    presentacion: p.presentacion.nombreCorto,
    precioCentavos: p.precioCentavos,
    existencia: p.existencia,
    stockMinimo: p.stockMinimo,
    imagen: urlImagen(p.id, p.imagenVersion),
    /** Etiquetas de códigos del rubro (OEM, REF…) para la tarjeta y la ficha. */
    codigos: rubro.codigosTarjeta?.(p) ?? [],
  };
}

/** "Ver información" de una tarjeta: los datos de la tarjeta y los del rubro (parte, OEM, compatibles…). */
export async function fichaCatalogo(db: Prisma.TransactionClient, id: number) {
  const { rubro } = await rubroActivo(db);
  const p = await db.producto.findFirst({
    where: { id, activo: true },
    include: {
      presentacion: { select: { nombreCorto: true } },
      tipo: { select: { nombre: true } },
      ...incluirFicha,
    },
  });
  if (!p)
    throw new NotFoundException('El producto no existe o fue dado de baja');
  const ampliacion = rubro.ampliarBusqueda
    ? await rubro.ampliarBusqueda(db, [p.id], '')
    : null;
  return {
    ...tarjeta(rubro, p),
    etiquetas: rubro.etiquetas,
    ...ampliacion?.datos.get(p.id),
  };
}
