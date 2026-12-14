import { Injectable } from '@nestjs/common';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import { MAXIMO_FILAS, filtro, periodoTexto, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { CierresQuery } from './reportes.schemas.js';

const resultados = { todos: 'Todos', cuadra: 'Cuadra', faltante: 'Faltante', sobrante: 'Sobrante' };

@Injectable()
export class CierresService {
  constructor(private readonly prisma: PrismaService) {}

  // Agrupar por lote evita consultar cada caja por separado y limita los parámetros de SQLite.
  private async movimientos(ids: number[]) {
    const totales = new Map<number, { ventas: number; vendido: number; otros: number; egresos: number; variacionQr: number }>();
    for (let pos = 0; pos < ids.length; pos += 500) {
      const turnoId = { in: ids.slice(pos, pos + 500) };
      for (const id of turnoId.in) totales.set(id, { ventas: 0, vendido: 0, otros: 0, egresos: 0, variacionQr: 0 });
      const [ventas, otros, gastos, compras] = await Promise.all([
        this.prisma.venta.groupBy({
          by: ['turnoId'], where: { turnoId, activo: true, anulada: false },
          _count: true, _sum: { pagoEfectivoCentavos: true, pagoQrCentavos: true },
        }),
        this.prisma.otroIngreso.groupBy({ by: ['turnoId'], where: { turnoId, anulado: false }, _sum: { montoCentavos: true, montoQrCentavos: true } }),
        this.prisma.gasto.groupBy({ by: ['turnoId'], where: { turnoId, anulado: false }, _sum: { montoCentavos: true, montoQrCentavos: true } }),
        this.prisma.compra.groupBy({
          by: ['turnoId'], where: { turnoId, anulada: false }, _sum: { pagoEfectivoCentavos: true, pagoQrCentavos: true },
        }),
      ]);
      for (const v of ventas) {
        const total = totales.get(v.turnoId!)!;
        total.ventas = v._count;
        total.variacionQr += v._sum.pagoQrCentavos ?? 0;
        total.vendido = (v._sum.pagoEfectivoCentavos ?? 0) + (v._sum.pagoQrCentavos ?? 0);
      }
      for (const i of otros) {
        const total = totales.get(i.turnoId!)!;
        total.otros = i._sum.montoCentavos ?? 0;
        total.variacionQr += i._sum.montoQrCentavos ?? 0;
      }
      for (const g of gastos) {
        const total = totales.get(g.turnoId!)!;
        total.egresos = g._sum.montoCentavos ?? 0;
        total.variacionQr -= g._sum.montoQrCentavos ?? 0;
      }
      for (const c of compras) {
        totales.get(c.turnoId!)!.variacionQr -= c._sum.pagoQrCentavos ?? 0;
        totales.get(c.turnoId!)!.egresos += (c._sum.pagoEfectivoCentavos ?? 0) + (c._sum.pagoQrCentavos ?? 0);
      }
    }
    return totales;
  }

  async listar({ desde, hasta, usuarioIds, resultado, q }: CierresQuery, usuario: UsuarioSesion) {
    const fin = new Date(hasta + 'T00:00:00');
    fin.setDate(fin.getDate() + 1);
    const periodo = { cerradaEn: { gte: new Date(desde + 'T00:00:00'), lt: fin } };
    const numero = /^\d{1,10}$/.test(q) && Number(q) <= 2147483647 ? Number(q) : undefined;
    const diferencia = { todos: undefined, cuadra: 0, faltante: { lt: 0 }, sobrante: { gt: 0 } }[resultado];
    // Leer los importes guardados al cerrar, sin reconstruir cada turno desde sus movimientos.
    const [filas, cajeros] = await Promise.all([
      this.prisma.cajaTurno.findMany({
        where: {
          ...periodo,
          usuarioId: usuario.esAdmin ? (usuarioIds.length ? { in: usuarioIds } : undefined) : usuario.id,
          diferenciaCentavos: diferencia,
          ...(q && { OR: [
            ...(numero !== undefined ? [{ id: numero }] : []),
            { usuario: { nombre: { contains: q } } }, { observacion: { contains: q } },
          ] }),
        },
        orderBy: [{ cerradaEn: 'desc' }, { id: 'desc' }],
        take: MAXIMO_FILAS + 1,
        select: {
          id: true, abiertaEn: true, cerradaEn: true, observacion: true,
          usuario: { select: { nombre: true } },
          montoInicialCentavos: true, esperadoCentavos: true, contadoCentavos: true, diferenciaCentavos: true,
          montoInicialQrCentavos: true, esperadoQrCentavos: true,
        },
      }),
      usuario.esAdmin ? this.prisma.cajaTurno.findMany({
        where: periodo, distinct: ['usuarioId'], select: { usuario: { select: { id: true, nombre: true } } },
        orderBy: { usuario: { nombre: 'asc' } },
      }) : [],
    ]);
    const turnos = filas.slice(0, MAXIMO_FILAS);
    const movimientos = await this.movimientos(turnos.map((t) => t.id));
    const totales = { vendido: 0, egresos: 0, flujo: 0 };
    const cierres = turnos.map((t) => {
      const { ventas, vendido, otros, egresos, variacionQr } = movimientos.get(t.id)!;
      const fondo = t.montoInicialCentavos + t.montoInicialQrCentavos;
      // Los cierres anteriores al registro de saldo QR se reconstruyen con los movimientos del turno.
      const esperadoQr = t.esperadoQrCentavos ?? t.montoInicialQrCentavos + variacionQr;
      const ingresos = fondo + vendido + otros;
      // Sumar los saldos iniciales de varios turnos duplicaría el dinero que se arrastra.
      totales.vendido += vendido;
      totales.egresos += egresos;
      totales.flujo += vendido + otros - egresos;
      return {
        id: t.id, cajero: t.usuario.nombre, apertura: t.abiertaEn, cierre: t.cerradaEn!,
        fondo, ventas, vendido, ingresos, egresos, saldoNeto: ingresos - egresos,
        esperado: t.esperadoCentavos === null ? ingresos - egresos : t.esperadoCentavos + esperadoQr,
        esperadoQr,
        contado: t.contadoCentavos === null ? null : t.contadoCentavos + esperadoQr,
        diferencia: t.diferenciaCentavos, observacion: t.observacion,
      };
    });
    let faltantes = 0, sobrantes = 0, cuadrados = 0;
    for (const { diferencia: d } of cierres) {
      if (d === null) continue;
      if (d === 0) cuadrados++;
      else if (d < 0) faltantes -= d;
      else sobrantes += d;
    }
    return { cierres, totales, cajeros: cajeros.map((c) => c.usuario), cuadrados, faltantes, sobrantes, recortado: filas.length > MAXIMO_FILAS };
  }

  async exportar(query: CierresQuery, usuario: UsuarioSesion): Promise<Exportable> {
    const { cierres, totales, cajeros, cuadrados, faltantes, sobrantes, recortado } = await this.listar(query, usuario);
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Fecha de cierre', periodoTexto(query.desde, query.hasta));
    filtro(filtros, 'Cajero', usuario.esAdmin ? cajeros.filter((c) => query.usuarioIds.includes(c.id)).map((c) => c.nombre).join(', ') : usuario.nombre);
    filtro(filtros, 'Resultado', resultados[query.resultado]);
    filtro(filtros, 'Búsqueda', query.q);
    filtro(filtros, 'Ingresos', 'Incluyen fondo inicial en efectivo y QR');
    filtro(filtros, 'Cuadre', 'Esperado y contado incluyen el mismo saldo QR del sistema.');
    const bs = (v: number | null) => v === null ? null : v / 100;
    return {
      titulo: 'Cierres de caja', archivo: 'cierres-caja', horizontal: true, filtros, recortado,
      resumen: [
        { etiqueta: 'Vendido', valor: 'Bs ' + aMonto(totales.vendido) },
        { etiqueta: 'Egresos', valor: 'Bs ' + aMonto(totales.egresos) },
        { etiqueta: 'Flujo sin fondos iniciales', valor: 'Bs ' + aMonto(totales.flujo) },
        { etiqueta: 'Cuadrados', valor: String(cuadrados) },
        { etiqueta: 'Faltantes', valor: 'Bs ' + aMonto(faltantes) }, { etiqueta: 'Sobrantes', valor: 'Bs ' + aMonto(sobrantes) },
      ],
      columnas: [
        { titulo: 'Caja', ancho: 10 }, { titulo: 'Cajero', ancho: 18 },
        { titulo: 'Apertura', ancho: 17, tipo: 'fechaHora' }, { titulo: 'Cierre', ancho: 17, tipo: 'fechaHora' },
        { titulo: 'Ingresos', ancho: 13, tipo: 'dinero' },
        { titulo: 'Egresos', ancho: 13, tipo: 'dinero' }, { titulo: 'Saldo neto', ancho: 14, tipo: 'dinero' },
        { titulo: 'Esperado', ancho: 13, tipo: 'dinero' }, { titulo: 'Contado', ancho: 13, tipo: 'dinero' },
        { titulo: 'Diferencia', ancho: 17, tipo: 'dinero' }, { titulo: 'Observación', ancho: 18 },
      ],
      filas: cierres.map((c) => [String(c.id).padStart(5, '0'), c.cajero, c.apertura, c.cierre,
        bs(c.ingresos), bs(c.egresos), bs(c.saldoNeto), bs(c.esperado), bs(c.contado), bs(c.diferencia), c.observacion]),
    };
  }
}
