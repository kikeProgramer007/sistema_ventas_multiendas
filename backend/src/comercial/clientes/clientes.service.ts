import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ordenListado, paginar, type Direccion } from '../../shared/utilidades/paginacion.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import { CLIENTE_GENERAL_ID, type ClienteDto, type ExportarClientesQuery, type ListadoClientesQuery } from './clientes.schemas.js';
import { MAXIMO_FILAS, filtro, periodoTexto, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';

/** Columnas por las que se puede ordenar el listado (?orden=…&dir=asc|desc). */
const ORDEN_CLIENTES: Record<string, (d: Direccion) => Prisma.ClienteOrderByWithRelationInput> = {
  nombre: (d) => ({ nombre: d }),
  telefono: (d) => ({ telefono: d }),
  direccion: (d) => ({ direccion: d }),
};

type Filtros = Omit<ListadoClientesQuery, 'pagina' | 'porPagina'>;

/** Ventas que cuentan como compra del cliente (válidas y, si hay período, dentro de él). */
function ventasDelPeriodo(query: Filtros): Prisma.VentaWhereInput {
  const where: Prisma.VentaWhereInput = { activo: true, anulada: false };
  if (query.desde || query.hasta) {
    where.fecha = {
      ...(query.desde ? { gte: new Date(`${query.desde}T00:00:00`) } : {}),
      ...(query.hasta ? { lt: new Date(new Date(`${query.hasta}T00:00:00`).getTime() + 86_400_000) } : {}),
    };
  }
  return where;
}

const campos = { id: true, nombre: true, telefono: true, direccion: true } satisfies Prisma.ClienteSelect;

@Injectable()
export class ClientesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Condiciones del listado (las mismas para la pantalla y para exportar). */
  private filtroListado(query: Filtros): Prisma.ClienteWhereInput {
    const where: Prisma.ClienteWhereInput = { activo: true };
    if (query.q) where.OR = [{ nombre: { contains: query.q } }, { telefono: { contains: query.q } }];
    const ventas = ventasDelPeriodo(query);
    if (query.compras === 'con') where.ventas = { some: ventas };
    if (query.compras === 'sin') where.ventas = { none: ventas };
    // Con período y sin elegir "con/sin compras": se muestran los que compraron en esas fechas.
    if (!query.compras && (query.desde || query.hasta)) where.ventas = { some: ventas };
    return where;
  }

  /** Total comprado (Bs) por cliente en el período. */
  private async totales(ids: number[], query: Filtros) {
    if (ids.length === 0) return new Map<number, number>();
    const sumas = await this.prisma.venta.groupBy({ by: ['clienteId'], where: { ...ventasDelPeriodo(query), clienteId: { in: ids } }, _sum: { totalCentavos: true } });
    return new Map(sumas.map((s) => [s.clienteId, s._sum.totalCentavos ?? 0]));
  }

  /** Clientes con los filtros, listos para PDF o Excel. */
  async exportar(query: ExportarClientesQuery): Promise<Exportable> {
    const clientes = await this.prisma.cliente.findMany({
      where: this.filtroListado(query),
      select: { ...campos, _count: { select: { ventas: { where: ventasDelPeriodo(query) } } } },
      orderBy: ordenListado(query, ORDEN_CLIENTES, [{ nombre: 'asc' }]),
      take: MAXIMO_FILAS + 1,
    });
    const lista = clientes.slice(0, MAXIMO_FILAS);
    const totales = await this.totales(lista.map((c) => c.id), query);
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Compras', query.compras === 'con' ? 'Con compras' : query.compras === 'sin' ? 'Sin compras' : null);
    filtro(filtros, 'Período de compras', periodoTexto(query.desde, query.hasta));
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    const total = [...totales.values()].reduce((s, v) => s + v, 0) / 100;
    return {
      titulo: 'Clientes',
      archivo: 'clientes',
      filtros,
      columnas: [
        { titulo: 'Nombre', ancho: 30 },
        { titulo: 'Teléfono', ancho: 14 },
        { titulo: 'Dirección', ancho: 34 },
        { titulo: 'Compras', ancho: 9, tipo: 'entero' },
        { titulo: 'Total comprado (Bs)', ancho: 16, tipo: 'dinero' },
      ],
      filas: lista.map((c) => [c.nombre, c.telefono || '—', c.direccion || '—', c._count.ventas, (totales.get(c.id) ?? 0) / 100]),
      pie: [null, null, 'Total', lista.reduce((s, c) => s + c._count.ventas, 0), total],
      recortado: clientes.length > MAXIMO_FILAS,
    };
  }

  async listar(query: ListadoClientesQuery) {
    const where = this.filtroListado(query);
    const [clientes, total] = await this.prisma.$transaction([
      this.prisma.cliente.findMany({
        where,
        select: { ...campos, _count: { select: { ventas: { where: ventasDelPeriodo(query) } } } },
        // Sin orden elegido: el cliente general primero (id 1) y luego por antigüedad.
        orderBy: ordenListado(query, ORDEN_CLIENTES, [{ id: 'asc' }]),
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.cliente.count({ where }),
    ]);
    const totales = await this.totales(clientes.map((c) => c.id), query);
    const datos = clientes.map(({ _count, ...c }) => ({
      ...c,
      ventas: _count.ventas,
      totalComprado: aMonto(totales.get(c.id) ?? 0),
      esGeneral: c.id === CLIENTE_GENERAL_ID,
    }));
    return paginar(datos, total, query);
  }

  crear(dto: ClienteDto) {
    return this.prisma.cliente.create({ data: dto, select: campos });
  }

  async editar(id: number, dto: ClienteDto) {
    await this.buscarActivo(id);
    return this.prisma.cliente.update({ where: { id }, data: dto, select: campos });
  }

  async desactivar(id: number) {
    if (id === CLIENTE_GENERAL_ID) {
      throw new BadRequestException('El cliente "Público general" no se puede eliminar: se usa en las ventas sin cliente.');
    }
    await this.buscarActivo(id);
    // Borrado lógico: sus ventas anteriores siguen mostrando su nombre.
    await this.prisma.cliente.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActivo(id: number) {
    const cliente = await this.prisma.cliente.findFirst({ where: { id, activo: true } });
    if (!cliente) throw new NotFoundException('Cliente no encontrado');
    return cliente;
  }
}
