import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import { ordenListado, paginar, type Direccion } from '../../shared/utilidades/paginacion.js';
import { efectivoEnCaja } from '../caja/efectivo-caja.js';
import { alcanceMovimiento, turnoMovimiento } from '../caja/movimientos.js';
import { partesDeSuma, repartirMonto } from '../../shared/utilidades/pago-mixto.js';
import { MAXIMO_FILAS, filtro, periodoTexto, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';
import {
  NOMBRE_METODO,
  type AnularIngresoDto,
  type CrearIngresoDto,
  type ExportarIngresosQuery,
  type ListadoIngresosQuery,
  type MetodoIngreso,
} from './ingresos.schemas.js';

/** Columnas por las que se puede ordenar el listado (?orden=…&dir=asc|desc). */
const ORDEN_INGRESOS: Record<string, (d: Direccion) => Prisma.OtroIngresoOrderByWithRelationInput> = {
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
} satisfies Prisma.OtroIngresoInclude;
type IngresoCompleto = Prisma.OtroIngresoGetPayload<{ include: typeof incluir }>;

const inicioDia = (iso: string, sumar = 0) => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d + sumar);
};

/**
 * Otros ingresos: dinero que entra sin ser una venta (reposición de cambio, aporte, cobro de una deuda…).
 * En efectivo entra al cajón de la caja abierta de quien lo registra (suma al efectivo esperado).
 */
@Injectable()
export class IngresosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
  ) {}

  async registrar(dto: CrearIngresoDto, usuario: UsuarioSesion) {
    const categoria = await this.prisma.categoriaIngreso.findFirst({ where: { id: dto.categoriaId, activo: true } });
    if (!categoria) throw new NotFoundException('La categoría ya no existe. Actualiza la pantalla y elige otra.');

    const ingreso = await this.prisma.$transaction(async (tx) => {
      const pago = repartirMonto(dto.metodo, dto.monto, dto.montoQr);
      const turno = await turnoMovimiento(tx, usuario, pago.efectivo);
      return tx.otroIngreso.create({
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
    this.eventos.emitir('ingresos:actualizados', {});
    return formatear(ingreso);
  }

  /** Condiciones del listado (las mismas para la pantalla y para exportar). */
  private filtroListado(query: Omit<ListadoIngresosQuery, 'pagina' | 'porPagina'>, usuario: UsuarioSesion): Prisma.OtroIngresoWhereInput {
    const condiciones: Prisma.OtroIngresoWhereInput[] = [];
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

  async listar(query: ListadoIngresosQuery, usuario: UsuarioSesion) {
    const where = this.filtroListado(query, usuario);
    const [ingresos, total, suma] = await this.prisma.$transaction([
      this.prisma.otroIngreso.findMany({ where, include: incluir, orderBy: ordenListado(query, ORDEN_INGRESOS, [{ id: 'desc' }]), skip: (query.pagina - 1) * query.porPagina, take: query.porPagina }),
      this.prisma.otroIngreso.count({ where }),
      this.prisma.otroIngreso.aggregate({ where: { AND: [where, { anulado: false }] }, _sum: { montoCentavos: true, montoQrCentavos: true }, _count: true }),
    ]);
    const partes = partesDeSuma(suma._sum);
    return {
      ...paginar(ingresos.map(formatear), total, query),
      totalIngresado: aMonto(suma._sum.montoCentavos ?? 0),
      ingresosValidos: suma._count,
      // Lo recibido en efectivo y por QR (un mixto suma en los dos)
      porMetodo: { efectivo: aMonto(partes.efectivo), qr: aMonto(partes.qr) },
    };
  }

  async obtener(id: number, usuario: UsuarioSesion) {
    const ingreso = await this.prisma.otroIngreso.findFirst({ where: { id, ...alcanceMovimiento(usuario) }, include: incluir });
    if (!ingreso) throw new NotFoundException('Ingreso no encontrado');
    return formatear(ingreso);
  }

  async anular(id: number, dto: AnularIngresoDto, usuario: UsuarioSesion) {
    if (!usuario.esAdmin) throw new ForbiddenException('Solo el administrador puede anular ingresos.');
    await this.prisma.$transaction(async (tx) => {
      const ingreso = await tx.otroIngreso.findUnique({ where: { id }, include: { turno: true } });
      if (!ingreso) throw new NotFoundException('Ingreso no encontrado');
      if (ingreso.anulado) throw new ConflictException('Este ingreso ya fue anulado.');
      // Si el efectivo entró a una caja que sigue abierta, tiene que seguir estando ahí para sacarlo.
      const efectivoIngreso = ingreso.montoCentavos - ingreso.montoQrCentavos;
      if (efectivoIngreso > 0 && ingreso.turno && !ingreso.turno.cerradaEn) {
        const disponible = await efectivoEnCaja(tx, ingreso.turno);
        if (efectivoIngreso > disponible) {
          throw new ConflictException({ message: `En esa caja quedan Bs ${aMonto(disponible)} en efectivo: no se puede anular este ingreso.`, codigo: 'SIN_EFECTIVO' });
        }
      }
      await tx.otroIngreso.update({
        where: { id },
        data: { anulado: true, anuladoEn: new Date(), anuladoPorId: usuario.id, motivoAnulacion: `${dto.tipo}: ${dto.descripcion}` },
      });
    });
    this.eventos.emitir('ingresos:actualizados', {});
    return this.obtener(id, usuario);
  }

  /** Usuarios para el filtro "Registró". */
  usuarios() {
    return this.prisma.usuario.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } });
  }

  async exportar(query: ExportarIngresosQuery, usuario: UsuarioSesion): Promise<Exportable> {
    const where = this.filtroListado(query, usuario);
    const nombres = { select: { nombre: true }, orderBy: { nombre: 'asc' } } as const;
    const [ingresos, suma, categorias, usuarios] = await Promise.all([
      this.prisma.otroIngreso.findMany({ where, include: incluir, orderBy: ordenListado(query, ORDEN_INGRESOS, [{ id: 'desc' }]), take: MAXIMO_FILAS + 1 }),
      this.prisma.otroIngreso.aggregate({ where: { AND: [where, { anulado: false }] }, _sum: { montoCentavos: true, montoQrCentavos: true }, _count: true }),
      query.categoriaIds.length ? this.prisma.categoriaIngreso.findMany({ where: { id: { in: query.categoriaIds } }, ...nombres }) : [],
      usuario.esAdmin && query.usuarioIds.length ? this.prisma.usuario.findMany({ where: { id: { in: query.usuarioIds } }, ...nombres }) : [],
    ]);
    const unidos = (r: { nombre: string }[]) => r.map((x) => x.nombre).join(', ');
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Caja', usuario.esAdmin ? (query.turnoId === undefined ? 'Todas y fuera de caja' : query.turnoId ? `N.º ${query.turnoId}` : 'Fuera de caja') : `Turno actual de ${usuario.nombre}`);
    filtro(filtros, 'Estado', { todos: null, validos: 'Válidos', anulados: 'Anulados' }[query.estado]);
    filtro(filtros, categorias.length > 1 ? 'Categorías' : 'Categoría', unidos(categorias));
    filtro(filtros, 'Recibido por', query.metodos.map((m) => NOMBRE_METODO[m]).join(', '));
    filtro(filtros, usuarios.length > 1 ? 'Registraron' : 'Registró', unidos(usuarios));
    filtro(filtros, 'Período', periodoTexto(query.desde, query.hasta));
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    const lista = ingresos.slice(0, MAXIMO_FILAS);
    const totalBs = (suma._sum.montoCentavos ?? 0) / 100;
    const partes = partesDeSuma(suma._sum);
    const deMetodo = (m: 'efectivo' | 'qr') => partes[m] / 100;
    return {
      titulo: 'Otros ingresos',
      archivo: 'otros-ingresos',
      horizontal: true,
      filtros,
      resumen: [
        { etiqueta: 'Total ingresado', valor: `Bs ${totalBs.toFixed(2)}` },
        { etiqueta: 'A la caja (efectivo)', valor: `Bs ${deMetodo('efectivo').toFixed(2)}` },
        { etiqueta: 'Por QR', valor: `Bs ${deMetodo('qr').toFixed(2)}` },
        { etiqueta: 'Ingresos válidos', valor: String(suma._count) },
      ],
      columnas: [
        { titulo: 'N°', ancho: 7, tipo: 'entero' },
        { titulo: 'Fecha', ancho: 15, tipo: 'fechaHora' },
        { titulo: 'Categoría', ancho: 24 },
        { titulo: 'Descripción', ancho: 34 },
        { titulo: 'Recibido por', ancho: 16 },
        { titulo: 'Registró', ancho: 16 },
        { titulo: 'Monto (Bs)', ancho: 12, tipo: 'dinero' },
        { titulo: 'Estado', ancho: 10 },
      ],
      filas: lista.map((g) => [
        g.id,
        g.fecha,
        g.categoria.nombre,
        g.descripcion,
        NOMBRE_METODO[g.metodo as MetodoIngreso] ?? g.metodo,
        g.usuario.nombre + (g.turnoId ? ` (Caja ${g.turnoId})` : ' (Fuera de caja)'),
        g.montoCentavos / 100,
        g.anulado ? 'Anulado' : 'Válido',
      ]),
      pie: [null, null, null, null, null, 'Total', totalBs, null],
      resaltar: (f) => (f[7] === 'Anulado' ? 'gris' : undefined),
      recortado: ingresos.length > MAXIMO_FILAS,
    };
  }
}

function formatear(g: IngresoCompleto) {
  return {
    turnoId: g.turnoId,
    id: g.id,
    fecha: g.fecha.toISOString(),
    categoria: g.categoria,
    descripcion: g.descripcion,
    monto: aMonto(g.montoCentavos),
    metodo: g.metodo as MetodoIngreso,
    // Partes del pago (en mixto, las dos)
    montoEfectivo: aMonto(g.montoCentavos - g.montoQrCentavos),
    montoQr: aMonto(g.montoQrCentavos),
    usuario: g.usuario,
    aCaja: g.turnoId !== null && g.montoCentavos > g.montoQrCentavos,
    anulado: g.anulado,
    anuladoEn: g.anuladoEn?.toISOString() ?? null,
    anuladoPor: g.anuladoPor?.nombre ?? null,
    motivoAnulacion: g.motivoAnulacion,
  };
}
