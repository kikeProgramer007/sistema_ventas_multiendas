import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { NotificacionesService } from '../../sistema/notificaciones/notificaciones.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import { efectivoEnCaja } from '../caja/efectivo-caja.js';
import { alcanceMovimiento, turnoMovimiento } from '../caja/movimientos.js';
import { partesDeSuma, repartirMonto } from '../../shared/utilidades/pago-mixto.js';
import { ordenListado, paginar, type Direccion } from '../../shared/utilidades/paginacion.js';
import { MAXIMO_FILAS, filtro, periodoTexto, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';
import {
  NOMBRE_METODO,
  type AnularGastoDto,
  type CrearGastoDto,
  type ExportarGastosQuery,
  type ListadoGastosQuery,
  type MetodoGasto,
} from './gastos.schemas.js';

/** Columnas por las que se puede ordenar el listado (?orden=…&dir=asc|desc). */
const ORDEN_GASTOS: Record<string, (d: Direccion) => Prisma.GastoOrderByWithRelationInput> = {
  id: (d) => ({ id: d }),
  fecha: (d) => ({ fecha: d }),
  descripcion: (d) => ({ descripcion: d }),
  metodo: (d) => ({ metodo: d }),
  usuario: (d) => ({ usuario: { nombre: d } }),
  monto: (d) => ({ montoCentavos: d }),
};

const incluir = {
  categoria: { select: { id: true, nombre: true } },
  usuario: { select: { id: true, nombre: true } },
  anuladoPor: { select: { nombre: true } },
} satisfies Prisma.GastoInclude;
type GastoCompleto = Prisma.GastoGetPayload<{ include: typeof incluir }>;

const inicioDia = (iso: string, sumar = 0) => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d + sumar);
};

@Injectable()
export class GastosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
    private readonly notificaciones: NotificacionesService,
  ) {}

  async registrar(dto: CrearGastoDto, usuario: UsuarioSesion) {
    const categoria = await this.prisma.categoriaGasto.findFirst({ where: { id: dto.categoriaId, activo: true } });
    if (!categoria) throw new NotFoundException('La categoría ya no existe. Actualiza la pantalla y elige otra.');

    const gasto = await this.prisma.$transaction(async (tx) => {
      // Queda en la caja abierta de quien registra (sale en su arqueo); el efectivo además sale del cajón.
      const pago = repartirMonto(dto.metodo, dto.monto, dto.montoQr);
      const turno = await turnoMovimiento(tx, usuario, pago.efectivo);
      if (pago.efectivo > 0 && turno) {
        const disponible = await efectivoEnCaja(tx, turno);
        if (pago.efectivo > disponible) {
          throw new ConflictException({ message: `En tu caja hay Bs ${aMonto(disponible)} en efectivo: no alcanza para este gasto.`, codigo: 'SIN_EFECTIVO' });
        }
      }
      return tx.gasto.create({
        data: {
          categoriaId: dto.categoriaId,
          descripcion: dto.descripcion,
          montoCentavos: dto.monto,
          metodo: dto.metodo,
          montoQrCentavos: pago.qr,
          usuarioId: usuario.id,
          turnoId: turno?.id ?? null,
        },
        include: incluir,
      });
    });
    this.eventos.emitir('gastos:actualizados', {});
    if (!usuario.esAdmin) {
      void this.notificaciones.sistema({
        categoria: 'gasto',
        titulo: `${usuario.nombre} registró un gasto de Bs ${aMonto(gasto.montoCentavos)}`,
        mensaje: `${gasto.categoria.nombre}: ${gasto.descripcion} (${NOMBRE_METODO[gasto.metodo as MetodoGasto]}).`,
        enlace: '/gastos',
        permiso: 'configuracion',
        creadoPor: usuario,
      });
    }
    return formatear(gasto);
  }

  /** Condiciones del listado (las mismas para la pantalla y para exportar). */
  private filtroListado(query: Omit<ListadoGastosQuery, 'pagina' | 'porPagina'>, usuario: UsuarioSesion): Prisma.GastoWhereInput {
    const condiciones: Prisma.GastoWhereInput[] = [];
    condiciones.push(alcanceMovimiento(usuario, query.turnoId));
    if (query.estado === 'validos') condiciones.push({ anulado: false });
    if (query.estado === 'anulados') condiciones.push({ anulado: true });
    if (query.categoriaIds.length) condiciones.push({ categoriaId: { in: query.categoriaIds } });
    if (query.metodos.length) condiciones.push({ metodo: { in: [...query.metodos] } });
    if (query.usuarioIds.length) condiciones.push({ usuarioId: { in: query.usuarioIds } });
    if (query.desde || query.hasta) {
      condiciones.push({ fecha: { ...(query.desde ? { gte: inicioDia(query.desde) } : {}), ...(query.hasta ? { lt: inicioDia(query.hasta, 1) } : {}) } });
    }
    if (query.q) {
      const id = Number(query.q.replace(/^#/, ''));
      condiciones.push({
        OR: [{ descripcion: { contains: query.q } }, ...(Number.isInteger(id) && id > 0 ? [{ id }] : [])],
      });
    }
    return { AND: condiciones };
  }

  async listar(query: ListadoGastosQuery, usuario: UsuarioSesion) {
    const where = this.filtroListado(query, usuario);
    const [gastos, total, suma] = await this.prisma.$transaction([
      this.prisma.gasto.findMany({ where, include: incluir, orderBy: ordenListado(query, ORDEN_GASTOS, [{ id: 'desc' }]), skip: (query.pagina - 1) * query.porPagina, take: query.porPagina }),
      this.prisma.gasto.count({ where }),
      this.prisma.gasto.aggregate({ where: { AND: [where, { anulado: false }] }, _sum: { montoCentavos: true, montoQrCentavos: true }, _count: true }),
    ]);
    const partes = partesDeSuma(suma._sum);
    return {
      ...paginar(gastos.map(formatear), total, query),
      totalGastado: aMonto(suma._sum.montoCentavos ?? 0),
      gastosValidos: suma._count,
      // Lo pagado en efectivo y por QR (un mixto suma en los dos)
      porMetodo: { efectivo: aMonto(partes.efectivo), qr: aMonto(partes.qr) },
    };
  }

  async obtener(id: number, usuario: UsuarioSesion) {
    const gasto = await this.prisma.gasto.findFirst({ where: { id, ...alcanceMovimiento(usuario) }, include: incluir });
    if (!gasto) throw new NotFoundException('Gasto no encontrado');
    return formatear(gasto);
  }

  async anular(id: number, dto: AnularGastoDto, usuario: UsuarioSesion) {
    if (!usuario.esAdmin) throw new ForbiddenException('Solo el administrador puede anular gastos.');
    const { count } = await this.prisma.gasto.updateMany({
      where: { id, anulado: false },
      data: { anulado: true, anuladoEn: new Date(), anuladoPorId: usuario.id, motivoAnulacion: `${dto.tipo}: ${dto.descripcion}` },
    });
    if (count === 0) {
      const existe = await this.prisma.gasto.count({ where: { id } });
      throw existe ? new ConflictException('Este gasto ya fue anulado.') : new NotFoundException('Gasto no encontrado');
    }
    this.eventos.emitir('gastos:actualizados', {});
    return this.obtener(id, usuario);
  }

  /** Usuarios para el filtro "Registró". */
  usuarios() {
    return this.prisma.usuario.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } });
  }

  async exportar(query: ExportarGastosQuery, usuario: UsuarioSesion): Promise<Exportable> {
    const where = this.filtroListado(query, usuario);
    const nombres = { select: { nombre: true }, orderBy: { nombre: 'asc' } } as const;
    const [gastos, suma, categorias, usuarios] = await Promise.all([
      this.prisma.gasto.findMany({ where, include: incluir, orderBy: ordenListado(query, ORDEN_GASTOS, [{ id: 'desc' }]), take: MAXIMO_FILAS + 1 }),
      this.prisma.gasto.aggregate({ where: { AND: [where, { anulado: false }] }, _sum: { montoCentavos: true, montoQrCentavos: true }, _count: true }),
      query.categoriaIds.length ? this.prisma.categoriaGasto.findMany({ where: { id: { in: query.categoriaIds } }, ...nombres }) : [],
      usuario.esAdmin && query.usuarioIds.length ? this.prisma.usuario.findMany({ where: { id: { in: query.usuarioIds } }, ...nombres }) : [],
    ]);
    const unidos = (r: { nombre: string }[]) => r.map((x) => x.nombre).join(', ');
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Caja', usuario.esAdmin ? (query.turnoId === undefined ? 'Todas y fuera de caja' : query.turnoId ? `N.º ${query.turnoId}` : 'Fuera de caja') : `Turno actual de ${usuario.nombre}`);
    filtro(filtros, 'Estado', { todos: null, validos: 'Válidos', anulados: 'Anulados' }[query.estado]);
    filtro(filtros, categorias.length > 1 ? 'Categorías' : 'Categoría', unidos(categorias));
    filtro(filtros, 'Pago', query.metodos.map((m) => NOMBRE_METODO[m]).join(', '));
    filtro(filtros, usuarios.length > 1 ? 'Registraron' : 'Registró', unidos(usuarios));
    filtro(filtros, 'Período', periodoTexto(query.desde, query.hasta));
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    const lista = gastos.slice(0, MAXIMO_FILAS);
    const totalBs = (suma._sum.montoCentavos ?? 0) / 100;
    const partes = partesDeSuma(suma._sum);
    const deMetodo = (m: 'efectivo' | 'qr') => partes[m] / 100;
    return {
      titulo: 'Gastos',
      archivo: 'gastos',
      horizontal: true,
      filtros,
      resumen: [
        { etiqueta: 'Total gastado', valor: `Bs ${totalBs.toFixed(2)}` },
        { etiqueta: 'De la caja (efectivo)', valor: `Bs ${deMetodo('efectivo').toFixed(2)}` },
        { etiqueta: 'Por QR', valor: `Bs ${deMetodo('qr').toFixed(2)}` },
        { etiqueta: 'Gastos válidos', valor: String(suma._count) },
      ],
      columnas: [
        { titulo: 'N°', ancho: 7, tipo: 'entero' },
        { titulo: 'Fecha', ancho: 15, tipo: 'fechaHora' },
        { titulo: 'Categoría', ancho: 24 },
        { titulo: 'Descripción', ancho: 34 },
        { titulo: 'Pago', ancho: 16 },
        { titulo: 'Registró', ancho: 16 },
        { titulo: 'Monto (Bs)', ancho: 12, tipo: 'dinero' },
        { titulo: 'Estado', ancho: 10 },
      ],
      filas: lista.map((g) => [
        g.id,
        g.fecha,
        g.categoria.nombre,
        g.descripcion,
        NOMBRE_METODO[g.metodo as MetodoGasto] ?? g.metodo,
        g.usuario.nombre + (g.turnoId ? ` (Caja ${g.turnoId})` : ' (Fuera de caja)'),
        g.montoCentavos / 100,
        g.anulado ? 'Anulado' : 'Válido',
      ]),
      pie: [null, null, null, null, null, 'Total', totalBs, null],
      resaltar: (f) => (f[7] === 'Anulado' ? 'gris' : undefined),
      recortado: gastos.length > MAXIMO_FILAS,
    };
  }
}

function formatear(g: GastoCompleto) {
  return {
    turnoId: g.turnoId,
    id: g.id,
    fecha: g.fecha.toISOString(),
    categoria: g.categoria,
    descripcion: g.descripcion,
    monto: aMonto(g.montoCentavos),
    metodo: g.metodo as MetodoGasto,
    // Partes del pago (en mixto, las dos)
    montoEfectivo: aMonto(g.montoCentavos - g.montoQrCentavos),
    montoQr: aMonto(g.montoQrCentavos),
    usuario: g.usuario,
    deCaja: g.turnoId !== null && g.montoCentavos > g.montoQrCentavos,
    anulado: g.anulado,
    anuladoEn: g.anuladoEn?.toISOString() ?? null,
    anuladoPor: g.anuladoPor?.nombre ?? null,
    motivoAnulacion: g.motivoAnulacion,
  };
}
