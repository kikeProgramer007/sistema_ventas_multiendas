import {
  paginar,
  ordenListado,
  type ListadoQuery,
} from '../../shared/utilidades/paginacion.js';
import {
  MAXIMO_FILAS,
  type Exportable,
} from '../../shared/exportacion/exportacion.types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { z } from 'zod';
import { perfil, exigirModulo } from '../../sistema/rubros/perfil.js';
import { VentasService } from '../ventas/ventas.service.js';
import type { BuscarQuery } from '../ventas/ventas.schemas.js';
import type {
  NuevaCotizacion,
  CambioEstado,
  CobroCotizacion,
  CatalogoQuery,
} from './cotizaciones.types.js';
import { fichaCatalogo, filtrosCatalogo, paginaCatalogo } from './catalogo.js';
@Injectable()
export class CotizacionesService {
  constructor(
    private readonly db: PrismaService,
    private readonly ventas: VentasService,
  ) {}
  productos(q: BuscarQuery) {
    return this.ventas.buscarProductos(q);
  }
  filtrosCatalogo() {
    return filtrosCatalogo(this.db);
  }
  fichaCatalogo(id: number) {
    return fichaCatalogo(this.db, id);
  }
  catalogo(q: CatalogoQuery) {
    return paginaCatalogo(this.db, q);
  }
  clientes(q: BuscarQuery) {
    return this.ventas.buscarClientes(q);
  }
  async resumen(desde?: string, hasta?: string) {
    const fecha = z.iso.date();
    if (
      (desde && !fecha.safeParse(desde).success) ||
      (hasta && !fecha.safeParse(hasta).success) ||
      (desde && hasta && desde > hasta)
    )
      throw new BadRequestException('Revisa las fechas del reporte');
    const fin = hasta ? new Date(hasta + 'T00:00:00') : undefined;
    if (fin) fin.setDate(fin.getDate() + 1);
    const ahora = new Date();
    const estados = [
      'BORRADOR',
      'PENDIENTE',
      'APROBADA',
      'VENCIDA',
      'RECHAZADA',
      'ANULADA',
      'CONVERTIDA',
    ];
    const abiertos = estados.slice(0, 3);
    const filas = await this.db.$transaction(
      estados.map((estado) =>
        this.db.cotizacion.aggregate({
          where: {
            fecha: {
              gte: desde ? new Date(desde + 'T00:00:00') : undefined,
              lt: fin,
            },
            estado: estado === 'VENCIDA' ? { in: abiertos } : estado,
            vence:
              estado === 'VENCIDA'
                ? { lte: ahora }
                : abiertos.includes(estado)
                  ? { gt: ahora }
                  : undefined,
          },
          _count: true,
          _sum: { totalCentavos: true },
        }),
      ),
    );
    return filas.map((r, i) => ({
      estado: estados[i],
      cantidad: r._count,
      centavos: r._sum.totalCentavos ?? 0,
    }));
  }
  private criterio(busqueda?: string, antes?: string, estado?: string) {
    const q = busqueda?.trim().slice(0, 100);
    const numero = q?.replace(/^COT-/i, '');
    return {
      id: antes && /^\d{1,9}$/.test(antes) ? { lt: Number(antes) } : undefined,
      estado:
        estado === 'VENCIDA'
          ? { in: ['BORRADOR', 'PENDIENTE', 'APROBADA'] }
          : estado,
      vence:
        estado === 'VENCIDA'
          ? { lte: new Date() }
          : estado && ['BORRADOR', 'PENDIENTE', 'APROBADA'].includes(estado)
            ? { gt: new Date() }
            : undefined,
      OR: q
        ? [
            { nombreCliente: { contains: q } },
            { estado: { contains: q } },
            { detalles: { some: { descripcion: { contains: q } } } },
            ...(numero && /^\d{1,9}$/.test(numero)
              ? [{ id: Number(numero) }]
              : []),
          ]
        : undefined,
    };
  }
  private opciones(q: ListadoQuery & { estado?: string }) {
    return {
      where: this.criterio(q.q, undefined, q.estado),
      orderBy: ordenListado<Prisma.CotizacionOrderByWithRelationInput>(
        q,
        {
          id: (d) => ({ id: d }),
          cliente: (d) => ({ nombreCliente: d }),
          fecha: (d) => ({ fecha: d }),
          total: (d) => ({ totalCentavos: d }),
        },
        [{ id: 'desc' }],
      ),
    };
  }
  async historial(q: ListadoQuery & { estado?: string }) {
    const opciones = this.opciones(q);
    const [datos, total] = await Promise.all([
      this.filas({
        ...opciones,
        skip: (q.pagina - 1) * q.porPagina,
        take: q.porPagina,
      }),
      this.db.cotizacion.count({ where: opciones.where }),
    ]);
    return paginar(datos, total, q);
  }
  async reporte(q: ListadoQuery & { estado?: string }): Promise<Exportable> {
    const rows = await this.db.cotizacion.findMany({
      ...this.opciones(q),
      take: MAXIMO_FILAS + 1,
    });
    return {
      titulo: 'Historial de cotizaciones',
      archivo: 'cotizaciones',
      recortado: rows.length > MAXIMO_FILAS,
      filtros: [
        ...(q.q ? [{ etiqueta: 'Búsqueda', valor: q.q }] : []),
        ...(q.estado ? [{ etiqueta: 'Estado', valor: q.estado }] : []),
      ],
      columnas: [
        { titulo: 'Número', ancho: 16 },
        { titulo: 'Cliente', ancho: 32 },
        { titulo: 'Fecha', ancho: 15, tipo: 'fecha' },
        { titulo: 'Estado', ancho: 16 },
        { titulo: 'Total Bs', ancho: 16, tipo: 'dinero' },
      ],
      filas: rows
        .slice(0, MAXIMO_FILAS)
        .map((c) => [
          'COT-' + String(c.id).padStart(6, '0'),
          c.nombreCliente,
          c.fecha,
          this.estadoVisible(c),
          c.totalCentavos / 100,
        ]),
    };
  }
  private estadoVisible(c: { vence: Date; estado: string }) {
    return c.vence <= new Date() &&
      ['BORRADOR', 'PENDIENTE', 'APROBADA'].includes(c.estado)
      ? 'VENCIDA'
      : c.estado;
  }
  listar(antes?: string, busqueda?: string) {
    return this.filas({
      where: this.criterio(busqueda, antes),
      take: 40,
      orderBy: { id: 'desc' },
    });
  }
  async documento(id: number) {
    return (await this.filas({ where: { id } }))[0];
  }
  private async filas(
    opciones: Pick<
      Prisma.CotizacionFindManyArgs,
      'where' | 'orderBy' | 'take' | 'skip'
    >,
  ) {
    const rows = await this.db.cotizacion.findMany({
      ...opciones,
      include: {
        usuario: { select: { nombre: true } },
        detalles: {
          orderBy: { id: 'asc' },
          include: { producto: { select: { existencia: true, codigo: true } } },
        },
        historial: { orderBy: { id: 'asc' } },
      },
    });
    return rows.map(({ detalles, ...c }) => ({
      ...c,
      estado: this.estadoVisible(c),
      // Stock actual de cada producto (null en servicios), para avisar antes de convertir en venta.
      detalles: detalles.map(({ producto, ...l }) => ({
        ...l,
        codigo: producto?.codigo ?? null,
        existencia: producto?.existencia ?? null,
      })),
    }));
  }
  crear(d: NuevaCotizacion, u: UsuarioSesion) {
    return this.db.$transaction(async (tx) => {
      const config = await perfil(tx);
      if (!config?.cotizaciones)
        throw new ForbiddenException('Cotizaciones deshabilitadas');
      const cliente = await tx.cliente.findFirst({
        where: { id: d.clienteId, activo: true },
      });
      if (!cliente) throw new BadRequestException('Cliente no disponible');
      const ids = d.items.flatMap((i) =>
        i.tipo === 'producto' ? [i.productoId] : [],
      );
      if (new Set(ids).size !== ids.length)
        throw new BadRequestException('Agrupa las cantidades de cada repuesto');
      const productos = await tx.producto.findMany({
        where: { id: { in: ids }, activo: true },
      });
      const serviciosIds = d.items.flatMap((i) =>
        i.tipo === 'servicio' ? [i.servicioId] : [],
      );
      if (serviciosIds.length) await exigirModulo(tx, 'servicios');
      const servicios = await tx.servicio.findMany({
        where: { id: { in: serviciosIds }, activo: true },
      });
      let totalCentavos = 0;
      const detalles = d.items.map((i) => {
        const p =
          i.tipo === 'producto'
            ? productos.find((x) => x.id === i.productoId)
            : undefined;
        const s =
          i.tipo === 'servicio'
            ? servicios.find((x) => x.id === i.servicioId)
            : undefined;
        if ((!p && !s) || (i.tipo === 'producto' && i.porTira))
          throw new BadRequestException('Artículo no disponible por unidad');
        if (p && !config.sinStock && p.existencia < i.cantidad)
          throw new ConflictException(
            'No hay stock suficiente para cotizar ' + p.descripcion,
          );
        const precioCentavos =
          i.tipo === 'producto' ? p!.precioCentavos : i.precio;
        if (i.tipo === 'producto' && i.precioEsperado !== precioCentavos)
          throw new ConflictException(
            'El precio cambió. Vuelve a seleccionar el producto.',
          );
        const neto = i.cantidad * precioCentavos - i.descuento;
        if (
          neto <= 0 ||
          precioCentavos > 2147483647 ||
          i.descuento > 2147483647
        )
          throw new BadRequestException('Revisa el precio y descuento');
        totalCentavos += neto;
        return {
          productoId: p?.id,
          servicioId: s?.id,
          descripcion: p ? p.codigo + ' · ' + p.descripcion : s!.nombre,
          cantidad: i.cantidad,
          precioCentavos,
          descuentoCentavos: i.descuento,
        };
      });
      if (totalCentavos > 2147483647)
        throw new BadRequestException('Total demasiado alto');
      const estado = d.borrador ? 'BORRADOR' : 'PENDIENTE';
      if (d.editar) {
        const { id, revision } = d.editar;
        const cambio = await tx.cotizacion.updateMany({
          where: {
            id,
            revision,
            estado: 'BORRADOR',
            vence: { gt: new Date() },
          },
          data: {
            estado,
            revision: { increment: 1 },
            clienteId: cliente.id,
            nombreCliente: cliente.nombre,
            observaciones: d.observaciones,
            fecha: new Date(),
            vence: new Date(Date.now() + d.dias * 86400000),
            totalCentavos,
          },
        });
        if (!cambio.count)
          throw new ConflictException(
            'El borrador cambió o venció. Actualiza el historial.',
          );
        await tx.detalleCotizacion.deleteMany({ where: { cotizacionId: id } });
        return tx.cotizacion.update({
          where: { id },
          data: {
            detalles: { create: detalles },
            historial: { create: { estado, usuarioId: u.id } },
          },
        });
      }
      return tx.cotizacion.create({
        data: {
          usuarioId: u.id,
          clienteId: cliente.id,
          nombreCliente: cliente.nombre,
          estado,
          vence: new Date(Date.now() + d.dias * 86400000),
          observaciones: d.observaciones,
          totalCentavos,
          detalles: { create: detalles },
          historial: { create: { estado, usuarioId: u.id } },
        },
      });
    });
  }
  async estado(id: number, d: CambioEstado, u: UsuarioSesion) {
    const anteriores = {
      PENDIENTE: ['BORRADOR'],
      APROBADA: ['PENDIENTE'],
      RECHAZADA: ['PENDIENTE'],
      ANULADA: ['BORRADOR', 'PENDIENTE', 'APROBADA'],
    };
    return this.db.$transaction(async (tx) => {
      const r = await tx.cotizacion.updateMany({
        where: {
          id,
          estado: { in: anteriores[d.estado] },
          vence: { gt: new Date() },
        },
        data: d,
      });
      if (!r.count)
        throw new ConflictException('Cambio de estado no permitido');
      return tx.cambioCotizacion.create({
        data: { cotizacionId: id, usuarioId: u.id, ...d },
      });
    });
  }
  async convertir(id: number, d: CobroCotizacion, u: UsuarioSesion) {
    if (!u.esAdmin && !u.permisos.includes('nueva_venta'))
      throw new ForbiddenException('Se requiere permiso de venta');
    const c = await this.db.cotizacion.findUnique({
      where: { id },
      include: { detalles: true },
    });
    if (!c || c.estado !== 'APROBADA' || c.vence <= new Date())
      throw new ConflictException(
        'Se necesita una cotización aprobada y vigente',
      );
    return this.ventas.registrar(
      {
        ...d,
        clienteId: c.clienteId,
        items: c.detalles.map((l) =>
          l.productoId
            ? {
                tipo: 'producto',
                productoId: l.productoId,
                porTira: false,
                cantidad: l.cantidad,
                precioEsperado: l.precioCentavos,
                descuento: l.descuentoCentavos,
              }
            : {
                tipo: 'servicio',
                servicioId: l.servicioId!,
                precio: l.precioCentavos,
                cantidad: l.cantidad,
                descuento: l.descuentoCentavos,
              },
        ),
      },
      u,
      id,
    );
  }
}
