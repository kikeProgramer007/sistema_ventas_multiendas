import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import type { CrearNotificacionDto, ListarNotificacionesQuery } from './notificaciones.schemas.js';

export type CategoriaNotificacion = 'recordatorio' | 'aviso' | 'venta' | 'compra' | 'gasto' | 'stock' | 'caja';

/** Aviso que genera el sistema. */
export interface AvisoSistema {
  categoria: CategoriaNotificacion;
  titulo: string;
  mensaje?: string;
  enlace?: string;
  /** Solo lo ven quienes tengan este permiso (y el administrador). */
  permiso?: string;
  /** Quién lo provocó: a esa persona no se le muestra. */
  creadoPor?: UsuarioSesion;
}

const incluir = (usuarioId: number) =>
  ({
    creadoPor: { select: { id: true, nombre: true } },
    lecturas: { where: { usuarioId }, select: { leidaEn: true } },
  }) satisfies Prisma.NotificacionInclude;

type ConDatos = Prisma.NotificacionGetPayload<{ include: ReturnType<typeof incluir> }>;

const CADA = 30_000; // cada 30 s se revisan los recordatorios que llegaron a su hora

@Injectable()
export class NotificacionesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Notificaciones');
  private reloj?: NodeJS.Timeout;
  private revisando = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
  ) {}

  onModuleInit() {
    this.reloj = setInterval(() => void this.emitirPendientes(), CADA);
    this.reloj.unref();
  }

  onModuleDestroy() {
    clearInterval(this.reloj);
  }

  // ───────── Consultas del usuario ─────────

  async listar(usuario: UsuarioSesion, query: ListarNotificacionesQuery) {
    const visibles = this.visibles(usuario);
    const noLeidasWhere: Prisma.NotificacionWhereInput = { ...visibles, lecturas: { none: { usuarioId: usuario.id } } };
    const where = query.estado === 'no_leidas' ? noLeidasWhere : visibles;
    const [datos, total, noLeidas] = await Promise.all([
      this.prisma.notificacion.findMany({
        where,
        include: incluir(usuario.id),
        orderBy: [{ fechaAviso: 'desc' }, { id: 'desc' }],
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.notificacion.count({ where }),
      this.prisma.notificacion.count({ where: noLeidasWhere }),
    ]);
    return {
      datos: datos.map((n) => this.formatear(n, usuario)),
      total,
      noLeidas,
      pagina: query.pagina,
      porPagina: query.porPagina,
      paginas: Math.max(1, Math.ceil(total / query.porPagina)),
    };
  }

  /** Recordatorios y avisos programados para más adelante (los míos; el administrador ve todos). */
  async programadas(usuario: UsuarioSesion) {
    const datos = await this.prisma.notificacion.findMany({
      where: { fechaAviso: { gt: new Date() }, sistema: false, ...(usuario.esAdmin ? {} : { creadoPorId: usuario.id }) },
      include: incluir(usuario.id),
      orderBy: { fechaAviso: 'asc' },
    });
    return datos.map((n) => this.formatear(n, usuario));
  }

  async crear(usuario: UsuarioSesion, dto: CrearNotificacionDto) {
    if (dto.paraTodos && !usuario.esAdmin && !usuario.permisos.includes('configuracion')) {
      throw new ForbiddenException('Solo el administrador puede enviar avisos a todos los usuarios.');
    }
    const ahora = new Date();
    const fechaAviso = dto.fechaAviso ? new Date(dto.fechaAviso) : ahora;
    if (fechaAviso.getTime() < ahora.getTime() - 60_000) {
      throw new BadRequestException({ message: 'Datos no válidos', errores: [{ campo: 'fechaAviso', mensaje: 'Esa fecha y hora ya pasaron' }] });
    }
    const n = await this.prisma.notificacion.create({
      data: {
        categoria: dto.paraTodos ? 'aviso' : 'recordatorio',
        titulo: dto.titulo,
        mensaje: dto.mensaje,
        paraUsuarioId: dto.paraTodos ? null : usuario.id,
        creadoPorId: usuario.id,
        fechaAviso,
        emitida: fechaAviso <= ahora,
      },
      include: incluir(usuario.id),
    });
    // Un aviso para todos no queda "sin leer" para quien lo envió.
    if (dto.paraTodos && n.emitida) {
      await this.prisma.notificacionLectura.create({ data: { notificacionId: n.id, usuarioId: usuario.id } });
      n.lecturas.push({ leidaEn: new Date() });
    }
    if (n.emitida) this.emitir(n);
    else this.eventos.emitir('notificaciones:actualizadas', {}); // aparece en "Programados"
    return this.formatear(n, usuario);
  }

  async marcarLeida(usuario: UsuarioSesion, id: number) {
    const n = await this.prisma.notificacion.findFirst({ where: { id, ...this.visibles(usuario) }, select: { id: true } });
    if (!n) throw new NotFoundException('Notificación no encontrada');
    await this.prisma.notificacionLectura.upsert({
      where: { notificacionId_usuarioId: { notificacionId: id, usuarioId: usuario.id } },
      create: { notificacionId: id, usuarioId: usuario.id },
      update: {},
    });
    return { id };
  }

  async marcarTodas(usuario: UsuarioSesion) {
    const pendientes = await this.prisma.notificacion.findMany({
      where: { ...this.visibles(usuario), lecturas: { none: { usuarioId: usuario.id } } },
      select: { id: true },
    });
    if (pendientes.length) {
      await this.prisma.notificacionLectura.createMany({ data: pendientes.map((n) => ({ notificacionId: n.id, usuarioId: usuario.id })) });
    }
    return { marcadas: pendientes.length };
  }

  /** Cada uno elimina sus recordatorios y avisos; el administrador, cualquiera. */
  async eliminar(usuario: UsuarioSesion, id: number) {
    const n = await this.prisma.notificacion.findUnique({ where: { id }, select: { sistema: true, creadoPorId: true } });
    if (!n) throw new NotFoundException('Notificación no encontrada');
    if (!this.puedeEliminar(n, usuario)) throw new ForbiddenException('Solo puedes eliminar los recordatorios que creaste.');
    await this.prisma.notificacion.delete({ where: { id } });
    this.eventos.emitir('notificaciones:actualizadas', {});
    return { id };
  }

  // ───────── Avisos del sistema (los llaman otros módulos) ─────────

  /** Registra un aviso del sistema y lo envía en vivo. Nunca falla: un aviso no debe romper una venta. */
  async sistema(aviso: AvisoSistema): Promise<void> {
    try {
      const n = await this.prisma.notificacion.create({
        data: {
          categoria: aviso.categoria,
          titulo: aviso.titulo.slice(0, 120),
          mensaje: (aviso.mensaje ?? '').slice(0, 500),
          enlace: aviso.enlace,
          permiso: aviso.permiso,
          creadoPorId: aviso.creadoPor?.id,
          sistema: true,
          emitida: true,
        },
      });
      this.emitir(n);
    } catch (error) {
      this.logger.error(`No se pudo registrar el aviso "${aviso.titulo}"`, error instanceof Error ? error.stack : String(error));
    }
  }

  /** Después de una venta: avisa los productos que se quedaron sin stock. */
  async productosAgotados(ids: number[], usuario: UsuarioSesion): Promise<void> {
    try {
      if (!ids.length) return;
      const agotados = await this.prisma.producto.findMany({ where: { id: { in: ids }, activo: true, existencia: { lte: 0 } }, select: { descripcion: true } });
      for (const p of agotados) {
        await this.sistema({
          categoria: 'stock',
          titulo: `Se agotó: ${p.descripcion}`,
          mensaje: `Se vendió la última unidad (venta de ${usuario.nombre}). Hay que reponerlo.`,
          enlace: '/productos?alerta=agotados',
          permiso: 'productos',
          creadoPor: usuario,
        });
      }
    } catch (error) {
      this.logger.error('No se pudo revisar el stock agotado', error instanceof Error ? error.stack : String(error));
    }
  }

  // ───────── Internos ─────────

  /** Recordatorios programados que ya llegaron a su hora: se envían en vivo una sola vez. */
  async emitirPendientes() {
    if (this.revisando) return;
    this.revisando = true;
    try {
      const pendientes = await this.prisma.notificacion.findMany({ where: { emitida: false, fechaAviso: { lte: new Date() } }, take: 50 });
      for (const n of pendientes) {
        const { count } = await this.prisma.notificacion.updateMany({ where: { id: n.id, emitida: false }, data: { emitida: true } });
        if (count) this.emitir(n, true);
      }
    } catch (error) {
      this.logger.error('No se pudieron enviar los recordatorios', error instanceof Error ? error.stack : String(error));
    } finally {
      this.revisando = false;
    }
  }

  /** Lo que un usuario puede ver: ya llegó su hora, es para él (o para todos), tiene el permiso y no la provocó él. */
  private visibles(usuario: UsuarioSesion): Prisma.NotificacionWhereInput {
    return {
      fechaAviso: { lte: new Date() },
      AND: [
        { OR: [{ paraUsuarioId: null }, { paraUsuarioId: usuario.id }] },
        usuario.esAdmin ? {} : { OR: [{ permiso: null }, { permiso: { in: usuario.permisos } }] },
        { OR: [{ sistema: false }, { creadoPorId: null }, { creadoPorId: { not: usuario.id } }] },
      ],
    };
  }

  private emitir(
    n: { id: number; titulo: string; categoria: string; paraUsuarioId: number | null; permiso: string | null; creadoPorId: number | null; sistema: boolean },
    programada = false,
  ) {
    this.eventos.emitir('notificacion:nueva', {
      id: n.id,
      titulo: n.titulo,
      categoria: n.categoria,
      paraUsuarioId: n.paraUsuarioId,
      permiso: n.permiso,
      creadoPorId: n.creadoPorId,
      sistema: n.sistema,
      programada,
    });
  }

  private puedeEliminar(n: { sistema: boolean; creadoPorId: number | null }, usuario: UsuarioSesion) {
    return usuario.esAdmin || (!n.sistema && n.creadoPorId === usuario.id);
  }

  private formatear(n: ConDatos, usuario: UsuarioSesion) {
    return {
      id: n.id,
      categoria: n.categoria as CategoriaNotificacion,
      titulo: n.titulo,
      mensaje: n.mensaje,
      enlace: n.enlace,
      fechaAviso: n.fechaAviso.toISOString(),
      paraTodos: n.paraUsuarioId === null,
      creadoPor: n.creadoPor,
      sistema: n.sistema,
      leida: n.lecturas.length > 0,
      puedeEliminar: this.puedeEliminar(n, usuario),
    };
  }
}
