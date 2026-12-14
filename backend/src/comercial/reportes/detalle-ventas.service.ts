import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { MAXIMO_FILAS, fechaTexto, filtro, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';
import type { DetalleVentasQuery } from './reportes.schemas.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';

type Metodo = 'efectivo' | 'qr' | 'mixto';

/** Mismas reglas que el historial de ventas. */
const DONDE_PAGO: Record<Metodo, Prisma.VentaWhereInput> = {
  efectivo: { pagoQrCentavos: 0 },
  qr: { pagoQrCentavos: { gt: 0 }, pagoEfectivoCentavos: 0 },
  mixto: { pagoQrCentavos: { gt: 0 }, pagoEfectivoCentavos: { gt: 0 } },
};
const NOMBRE_PAGO: Record<Metodo, string> = { efectivo: 'Efectivo', qr: 'QR', mixto: 'Mixto' };

function metodoDe(v: { pagoEfectivoCentavos: number; pagoQrCentavos: number }): Metodo {
  if (v.pagoQrCentavos > 0 && v.pagoEfectivoCentavos > 0) return 'mixto';
  return v.pagoQrCentavos > 0 ? 'qr' : 'efectivo';
}

/**
 * Reporte de ventas de un período: una fila por venta (ticket), sin las anuladas, con el descuento,
 * lo vendido (ya con descuento) y (solo para el administrador) el costo y la ganancia. La ganancia es solo de
 * productos: los servicios no tienen costo y no entran, igual que en el resto del sistema.
 */
@Injectable()
export class DetalleVentasService {
  constructor(private readonly prisma: PrismaService) {}

  private async ventas(query: DetalleVentasQuery) {
    const ventas = await this.prisma.venta.findMany({
      where: {
        activo: true,
        anulada: false,
        fecha: { gte: inicioDelDia(query.desde), lt: inicioDelDia(query.hasta, 1) },
        ...(query.usuarioIds.length ? { usuarioId: { in: query.usuarioIds } } : {}),
        ...(query.metodos.length ? { OR: query.metodos.map((m) => DONDE_PAGO[m]) } : {}),
      },
      select: {
        id: true,
        fecha: true,
        totalCentavos: true,
        pagoEfectivoCentavos: true,
        pagoQrCentavos: true,
        usuario: { select: { nombre: true } },
        cliente: { select: { nombre: true } },
        detalles: { select: { cantidad: true, costoCentavos: true, totalCentavos: true, descuentoCentavos: true, servicioId: true } },
      },
      orderBy: { fecha: 'asc' },
      take: MAXIMO_FILAS + 1,
    });
    const lista = ventas.slice(0, MAXIMO_FILAS).map((v) => {
      let descuento = 0, costo = 0, productos = 0;
      for (const d of v.detalles) {
        descuento += d.descuentoCentavos;
        if (!d.servicioId) {
          costo += d.cantidad * d.costoCentavos;
          productos += d.totalCentavos;
        }
      }
      return { ...v, descuento, costo, ganancia: productos - costo };
    });
    const t = { efectivo: 0, qr: 0, total: 0, descuento: 0, costo: 0, ganancia: 0 };
    for (const v of lista) {
      t.efectivo += v.pagoEfectivoCentavos;
      t.qr += v.pagoQrCentavos;
      t.total += v.totalCentavos;
      t.descuento += v.descuento;
      t.costo += v.costo;
      t.ganancia += v.ganancia;
    }
    return { lista, totales: t, recortado: ventas.length > MAXIMO_FILAS };
  }

  async listar(query: DetalleVentasQuery, usuario: UsuarioSesion) {
    const conGanancia = usuario.esAdmin;
    const { lista, totales, recortado } = await this.ventas(query);
    return {
      conGanancia,
      recortado,
      ventas: lista.map((v) => ({
        ticket: v.id,
        fecha: v.fecha.toISOString(),
        usuario: v.usuario.nombre,
        cliente: v.cliente.nombre,
        pago: metodoDe(v),
        efectivo: aMonto(v.pagoEfectivoCentavos),
        qr: aMonto(v.pagoQrCentavos),
        descuento: aMonto(v.descuento),
        vendido: aMonto(v.totalCentavos),
        ...(conGanancia ? { costo: aMonto(v.costo), ganancia: aMonto(v.ganancia) } : {}),
      })),
      totales: {
        ventas: lista.length,
        efectivo: aMonto(totales.efectivo),
        qr: aMonto(totales.qr),
        descuento: aMonto(totales.descuento),
        vendido: aMonto(totales.total),
        ...(conGanancia ? { costo: aMonto(totales.costo), ganancia: aMonto(totales.ganancia) } : {}),
      },
    };
  }

  async exportar(query: DetalleVentasQuery, usuario: UsuarioSesion): Promise<Exportable> {
    const conGanancia = usuario.esAdmin;
    const [{ lista, totales, recortado }, usuarios] = await Promise.all([
      this.ventas(query),
      query.usuarioIds.length ? this.prisma.usuario.findMany({ where: { id: { in: query.usuarioIds } }, select: { nombre: true }, orderBy: { nombre: 'asc' } }) : [],
    ]);
    const filtros: FiltroAplicado[] = [{ etiqueta: 'Período', valor: `${fechaTexto(query.desde)} al ${fechaTexto(query.hasta)}` }];
    filtro(filtros, usuarios.length > 1 ? 'Usuarios' : 'Usuario', usuarios.map((u) => u.nombre).join(', '));
    filtro(filtros, 'Pago', query.metodos.map((m) => NOMBRE_PAGO[m]).join(', '));
    return {
      titulo: 'Reporte de ventas',
      archivo: 'reporte-ventas',
      horizontal: true,
      filtros,
      resumen: [
        { etiqueta: 'Ventas', valor: String(lista.length) },
        { etiqueta: 'Efectivo', valor: `Bs ${aMonto(totales.efectivo)}` },
        { etiqueta: 'QR', valor: `Bs ${aMonto(totales.qr)}` },
        { etiqueta: 'Vendido', valor: `Bs ${aMonto(totales.total)}` },
        ...(conGanancia ? [{ etiqueta: 'Ganancia (solo productos)', valor: `Bs ${aMonto(totales.ganancia)}` }] : []),
      ],
      columnas: [
        { titulo: '#', ancho: 4, tipo: 'entero' },
        { titulo: 'Ticket', ancho: 8.5, tipo: 'entero' },
        { titulo: 'Fecha', ancho: 12.5, tipo: 'fecha' },
        { titulo: 'Usuario', ancho: 22 },
        { titulo: 'Cliente', ancho: 24 },
        { titulo: 'T. Pago', ancho: 10, alinear: 'center' },
        { titulo: 'Efectivo', ancho: 12, tipo: 'dinero' },
        { titulo: 'QR', ancho: 12, tipo: 'dinero' },
        { titulo: 'Descuento', ancho: 11, tipo: 'dinero' },
        { titulo: 'Vendido', ancho: 12, tipo: 'dinero' },
        ...(conGanancia ? ([{ titulo: 'Costo', ancho: 11, tipo: 'dinero' }, { titulo: 'Ganancia', ancho: 11, tipo: 'dinero' }] as const) : []),
      ],
      filas: lista.map((v, i) => [
        i + 1,
        v.id,
        v.fecha,
        v.usuario.nombre,
        v.cliente.nombre,
        NOMBRE_PAGO[metodoDe(v)],
        v.pagoEfectivoCentavos / 100,
        v.pagoQrCentavos / 100,
        v.descuento / 100,
        v.totalCentavos / 100,
        ...(conGanancia ? [v.costo / 100, v.ganancia / 100] : []),
      ]),
      pie: [
        null, null, null, null, null, 'Total',
        totales.efectivo / 100, totales.qr / 100, totales.descuento / 100, totales.total / 100,
        ...(conGanancia ? [totales.costo / 100, totales.ganancia / 100] : []),
      ],
      recortado,
    };
  }
}

function inicioDelDia(fecha: string, sumarDias = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + sumarDias);
}
