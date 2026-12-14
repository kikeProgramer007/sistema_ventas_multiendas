import type { PeriodoTurnosQuery } from './caja.schemas.js';
import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { NotificacionesService } from '../../sistema/notificaciones/notificaciones.service.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import type { AbrirTurnoDto, CerrarTurnoDto } from './caja.schemas.js';
import { esDeDiaAnterior } from './control-caja.js';
import { partesDeSuma } from '../../shared/utilidades/pago-mixto.js';

/** Cada cuánto se revisan las cajas abiertas por mucho tiempo, y cada cuánto se repite el aviso. */
const REVISAR_CADA = 10 * 60_000;
const REPETIR_AVISO = 24 * 3_600_000;

/**
 * Turnos de caja: cada vendedor abre su caja con un fondo de cambio, vende, y al final
 * cuenta el efectivo. Esperado = fondo + efectivo cobrado (sin ventas anuladas) + otros ingresos en efectivo
 * − gastos y compras pagados con efectivo de la caja.
 * Igual con la cuenta QR (solo referencia): QR esperado = saldo QR al abrir + cobrado por QR + otros ingresos QR
 * − gastos QR − compras pagadas por QR desde la caja.
 */
@Injectable()
export class TurnosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Caja');
  private reloj?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificaciones: NotificacionesService,
    private readonly eventos: EventosGateway,
  ) {}

  onModuleInit() {
    this.reloj = setInterval(() => void this.avisarCajasAbiertas(), REVISAR_CADA);
    this.reloj.unref();
  }

  onModuleDestroy() {
    clearInterval(this.reloj);
  }

  /**
   * Avisa al administrador (y a quien tiene permiso de arqueo) las cajas que llevan abiertas
   * más de las horas configuradas. El aviso se repite cada 24 h mientras siga abierta.
   */
  async avisarCajasAbiertas(ahora = new Date()) {
    try {
      const config = await this.prisma.configuracion.findFirst({ where: { activo: true }, orderBy: { id: 'asc' }, select: { horasAvisoCaja: true } });
      const horas = config?.horasAvisoCaja ?? 12;
      const turnos = await this.prisma.cajaTurno.findMany({
        where: {
          cerradaEn: null,
          abiertaEn: { lt: new Date(ahora.getTime() - horas * 3_600_000) },
          OR: [{ avisoAbiertaEn: null }, { avisoAbiertaEn: { lt: new Date(ahora.getTime() - REPETIR_AVISO) } }],
        },
        include: { usuario: { select: { nombre: true } } },
      });
      for (const t of turnos) {
        const abierta = Math.floor((ahora.getTime() - t.abiertaEn.getTime()) / 3_600_000);
        const tiempo = abierta >= 48 ? `${Math.floor(abierta / 24)} días` : `${abierta} horas`;
        await this.notificaciones.sistema({
          categoria: 'caja',
          titulo: `La caja de ${t.usuario.nombre} lleva ${tiempo} abierta`,
          mensaje: `Se abrió el ${t.abiertaEn.toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' })}. Pídele que la cierre contando el efectivo.`,
          enlace: '/caja/arqueo',
          permiso: 'arqueo',
        });
        await this.prisma.cajaTurno.update({ where: { id: t.id }, data: { avisoAbiertaEn: ahora } });
      }
      return turnos.length;
    } catch (error) {
      this.logger.error('No se pudieron revisar las cajas abiertas', error instanceof Error ? error.stack : String(error));
      return 0;
    }
  }

  /** Turno abierto del usuario con sus números al momento, o null. */
  async actual(usuario: UsuarioSesion) {
    const turno = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null }, include: { usuario: { select: { nombre: true } } } });
    return turno ? this.conResumen(turno) : null;
  }

  async abrir(usuario: UsuarioSesion, dto: AbrirTurnoDto) {
    const abierto = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null } });
    if (abierto) throw new ConflictException('Ya tienes la caja abierta.');
    const turno = await this.prisma.cajaTurno.create({
      data: { usuarioId: usuario.id, montoInicialCentavos: dto.montoInicial, montoInicialQrCentavos: dto.montoInicialQr },
      include: { usuario: { select: { nombre: true } } },
    });
    this.eventos.emitir('turnos:actualizados', {});
    return this.conResumen(turno);
  }

  async cerrar(usuario: UsuarioSesion, dto: CerrarTurnoDto) {
    const turno = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null } });
    if (!turno) throw new ConflictException('No tienes una caja abierta.');
    const x = await this.totales(turno.id);
    const esperado = turno.montoInicialCentavos + x.efectivo + x.ingresosEfectivo - x.gastosEfectivo - x.comprasEfectivo;
    const esperadoQr = qrEsperado(turno.montoInicialQrCentavos, x);
    // Solo cierra si sigue abierta (evita doble cierre desde dos pestañas).
    const { count } = await this.prisma.cajaTurno.updateMany({
      where: { id: turno.id, cerradaEn: null },
      data: {
        cerradaEn: new Date(),
        esperadoCentavos: esperado,
        esperadoQrCentavos: esperadoQr,
        contadoCentavos: dto.contado,
        diferenciaCentavos: dto.contado - esperado,
        observacion: dto.observacion,
      },
    });
    if (count === 0) throw new ConflictException('La caja ya fue cerrada.');
    this.eventos.emitir('turnos:actualizados', {});
    const diferencia = dto.contado - esperado;
    if (diferencia !== 0) {
      void this.notificaciones.sistema({
        categoria: 'caja',
        titulo: `Caja de ${usuario.nombre} cerrada con ${diferencia > 0 ? 'sobrante' : 'faltante'} de Bs ${aMonto(Math.abs(diferencia))}`,
        mensaje: `Esperado Bs ${aMonto(esperado)}, contado Bs ${aMonto(dto.contado)}.${dto.observacion ? ` Observación: ${dto.observacion}` : ''}`,
        enlace: '/caja/arqueo',
        permiso: 'arqueo',
        creadoPor: usuario,
      });
    }
    return this.obtener(turno.id, usuario);
  }

  // Solo datos para el selector, sin calcular un arqueo por cada turno.
  opciones({ desde, hasta }: PeriodoTurnosQuery, usuario: UsuarioSesion) {
    if (!usuario.esAdmin) throw new ForbiddenException('Solo el administrador puede consultar otras cajas.');
    const fin = hasta ? new Date(hasta + 'T00:00:00') : null;
    if (fin) fin.setDate(fin.getDate() + 1);
    return this.prisma.cajaTurno.findMany({
      where: {
        ...(fin && { abiertaEn: { lt: fin } }),
        ...(desde && { OR: [{ cerradaEn: null }, { cerradaEn: { gte: new Date(desde + 'T00:00:00') } }] }),
      },
      select: { id: true, abiertaEn: true, cerradaEn: true, usuario: { select: { nombre: true } } },
      orderBy: { id: 'desc' },
    });
  }

  /** Cajas abiertas ese día: todas para el administrador; las propias para los demás. */
  async delDia(fecha: string, usuario: UsuarioSesion) {
    const [a, m, d] = fecha.split('-').map(Number);
    const turnos = await this.prisma.cajaTurno.findMany({
      // El administrador ve las cajas de todos; los demás, solo las suyas.
      where: { abiertaEn: { gte: new Date(a, m - 1, d), lt: new Date(a, m - 1, d + 1) }, ...(usuario.esAdmin ? {} : { usuarioId: usuario.id }) },
      include: { usuario: { select: { nombre: true } } },
      orderBy: { id: 'asc' },
    });
    return Promise.all(turnos.map((t) => this.conResumen(t)));
  }

  /** Una caja: la ve su dueño o el administrador (los demás no ven montos de otras cajas). */
  async obtener(id: number, usuario: UsuarioSesion) {
    const turno = await this.prisma.cajaTurno.findUnique({ where: { id }, include: { usuario: { select: { nombre: true } } } });
    if (!turno) throw new NotFoundException('Turno no encontrado');
    if (turno.usuarioId !== usuario.id && !usuario.esAdmin) {
      throw new ForbiddenException('No puedes ver la caja de otro usuario.');
    }
    return this.conResumen(turno);
  }

  /**
   * Movimientos de un turno para el ticket de caja: ingresos (fondo, ventas, otros ingresos),
   * egresos (gastos) y el saldo, separados en efectivo y QR.
   */
  async movimientos(id: number, usuario: UsuarioSesion) {
    const turno = await this.obtener(id, usuario);
    const [gastos, ingresos, descuentos, ultima] = await Promise.all([
      this.prisma.gasto.aggregate({ where: { turnoId: id, anulado: false }, _sum: { montoCentavos: true, montoQrCentavos: true } }),
      this.prisma.otroIngreso.aggregate({ where: { turnoId: id, anulado: false }, _sum: { montoCentavos: true, montoQrCentavos: true } }),
      this.prisma.detalleVenta.aggregate({ where: { venta: { turnoId: id, anulada: false, activo: true } }, _sum: { descuentoCentavos: true } }),
      this.prisma.venta.findFirst({ where: { turnoId: id }, orderBy: { id: 'desc' }, select: { id: true } }),
    ]);
    const c = (m: string) => Math.round(Number(m) * 100);
    const g = partesDeSuma(gastos._sum);
    const i = partesDeSuma(ingresos._sum);
    const fondo = c(turno.montoInicial);
    const fondoQr = c(turno.montoInicialQr);
    const ventasEfectivo = c(turno.efectivo);
    const ventasQr = c(turno.qr);
    const totalIngresos = fondo + fondoQr + ventasEfectivo + ventasQr + i.efectivo + i.qr;
    const comprasEfectivo = c(turno.compras.total);
    const comprasQr = c(turno.compras.qr);
    const totalEgresos = g.efectivo + g.qr + comprasEfectivo + comprasQr;
    const efectivoSistema = fondo + ventasEfectivo + i.efectivo - g.efectivo - comprasEfectivo;
    const qrSistema = fondoQr + ventasQr + i.qr - g.qr - comprasQr;
    return {
      turno,
      ultimoTicket: ultima?.id ?? null,
      ingresos: {
        total: aMonto(totalIngresos),
        fondo: aMonto(fondo),
        // Saldo de la cuenta QR al abrir (referencia)
        fondoQr: aMonto(fondoQr),
        ventas: { total: aMonto(ventasEfectivo + ventasQr), efectivo: aMonto(ventasEfectivo), qr: aMonto(ventasQr) },
        otros: { total: aMonto(i.efectivo + i.qr), efectivo: aMonto(i.efectivo), qr: aMonto(i.qr) },
        descuentos: aMonto(descuentos._sum.descuentoCentavos ?? 0),
      },
      egresos: {
        total: aMonto(totalEgresos),
        gastos: { total: aMonto(g.efectivo + g.qr), efectivo: aMonto(g.efectivo), qr: aMonto(g.qr) },
        // Compras pagadas desde esta caja (efectivo del cajón y/o la cuenta QR)
        compras: { cantidad: turno.compras.cantidad, total: aMonto(comprasEfectivo + comprasQr), efectivo: aMonto(comprasEfectivo), qr: aMonto(comprasQr) },
      },
      saldo: {
        total: aMonto(totalIngresos - totalEgresos),
        efectivo: aMonto(efectivoSistema),
        // Lo que debería haber en la cuenta QR (referencia)
        cuentas: aMonto(qrSistema),
      },
    };
  }

  private async totales(turnoId: number) {
    const [validas, anuladas, gastos, ingresos, compras, gastosCaja, ingresosCaja] = await Promise.all([
      this.prisma.venta.aggregate({
        where: { turnoId, anulada: false, activo: true },
        _count: true,
        _sum: { totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true },
      }),
      this.prisma.venta.aggregate({ where: { turnoId, anulada: true }, _count: true, _sum: { totalCentavos: true } }),
      // Sumas de todo (efectivo = monto − parte QR) y cuántos movieron efectivo del cajón (efectivo o mixto)
      this.prisma.gasto.aggregate({ where: { turnoId, anulado: false }, _sum: { montoCentavos: true, montoQrCentavos: true } }),
      this.prisma.otroIngreso.aggregate({ where: { turnoId, anulado: false }, _sum: { montoCentavos: true, montoQrCentavos: true } }),
      // Compras pagadas desde esta caja ("Descontar de caja"): la parte en efectivo sale del cajón y la de QR de la cuenta.
      this.prisma.compra.aggregate({ where: { turnoId, anulada: false }, _count: true, _sum: { pagoEfectivoCentavos: true, pagoQrCentavos: true } }),
      this.prisma.gasto.count({ where: { turnoId, anulado: false, metodo: { in: ['efectivo', 'mixto'] } } }),
      this.prisma.otroIngreso.count({ where: { turnoId, anulado: false, metodo: { in: ['efectivo', 'mixto'] } } }),
    ]);
    const g = partesDeSuma(gastos._sum);
    const i = partesDeSuma(ingresos._sum);
    return {
      ventas: validas._count,
      total: validas._sum.totalCentavos ?? 0,
      efectivo: validas._sum.pagoEfectivoCentavos ?? 0,
      qr: validas._sum.pagoQrCentavos ?? 0,
      anuladas: anuladas._count,
      totalAnulado: anuladas._sum.totalCentavos ?? 0,
      gastos: gastosCaja,
      gastosEfectivo: g.efectivo,
      ingresos: ingresosCaja,
      ingresosEfectivo: i.efectivo,
      compras: compras._count,
      comprasEfectivo: compras._sum.pagoEfectivoCentavos ?? 0,
      comprasQr: compras._sum.pagoQrCentavos ?? 0,
      gastosQr: g.qr,
      ingresosQr: i.qr,
    };
  }

  private async conResumen(t: {
    id: number;
    usuarioId: number;
    abiertaEn: Date;
    cerradaEn: Date | null;
    montoInicialCentavos: number;
    montoInicialQrCentavos: number;
    esperadoCentavos: number | null;
    esperadoQrCentavos: number | null;
    contadoCentavos: number | null;
    diferenciaCentavos: number | null;
    observacion: string;
    usuario: { nombre: string };
  }) {
    const x = await this.totales(t.id);
    // Abierta: el esperado se calcula al momento. Cerrada: el que quedó guardado al cerrar.
    const esperado = t.esperadoCentavos ?? t.montoInicialCentavos + x.efectivo + x.ingresosEfectivo - x.gastosEfectivo - x.comprasEfectivo;
    const esperadoQr = t.esperadoQrCentavos ?? qrEsperado(t.montoInicialQrCentavos, x);
    return {
      id: t.id,
      usuario: { id: t.usuarioId, nombre: t.usuario.nombre },
      abiertaEn: t.abiertaEn.toISOString(),
      cerradaEn: t.cerradaEn?.toISOString() ?? null,
      abierta: t.cerradaEn === null,
      // Sigue abierta desde un día anterior (se debía cerrar ese día)
      deDiaAnterior: t.cerradaEn === null && esDeDiaAnterior(t.abiertaEn),
      fondoInicialTotal: aMonto(t.montoInicialCentavos + t.montoInicialQrCentavos),
      montoInicial: aMonto(t.montoInicialCentavos),
      montoInicialQr: aMonto(t.montoInicialQrCentavos),
      ventas: x.ventas,
      total: aMonto(x.total),
      efectivo: aMonto(x.efectivo),
      qr: aMonto(x.qr),
      anuladas: { cantidad: x.anuladas, total: aMonto(x.totalAnulado) },
      // Gastos pagados con efectivo de esta caja (restan del esperado)
      gastos: { cantidad: x.gastos, total: aMonto(x.gastosEfectivo) },
      // Compras pagadas desde esta caja: total = efectivo (resta del esperado); qr = de la cuenta QR
      compras: { cantidad: x.compras, total: aMonto(x.comprasEfectivo), qr: aMonto(x.comprasQr) },
      // Cuenta QR (referencia): saldo al abrir, entradas, salidas y lo que debería haber
      cuentaQr: {
        inicial: aMonto(t.montoInicialQrCentavos),
        ventas: aMonto(x.qr),
        otrosIngresos: aMonto(x.ingresosQr),
        gastos: aMonto(x.gastosQr),
        compras: aMonto(x.comprasQr),
        esperado: aMonto(esperadoQr),
      },
      // Otros ingresos recibidos en efectivo en esta caja (suman al esperado)
      otrosIngresos: { cantidad: x.ingresos, total: aMonto(x.ingresosEfectivo) },
      esperadoTotal: aMonto(esperado + esperadoQr),
      esperado: aMonto(esperado),
      contado: t.contadoCentavos === null ? null : aMonto(t.contadoCentavos),
      diferencia: t.diferenciaCentavos === null ? null : aMonto(t.diferenciaCentavos),
      observacion: t.observacion,
    };
  }
}

/** QR que debería haber en la cuenta al cerrar (referencia): saldo al abrir + entradas QR − salidas QR. */
function qrEsperado(inicialQr: number, x: { qr: number; ingresosQr: number; gastosQr: number; comprasQr: number }) {
  return inicialQr + x.qr + x.ingresosQr - x.gastosQr - x.comprasQr;
}
