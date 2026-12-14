import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ArqueoQuery, DetalleArqueoQuery } from './caja.schemas.js';
import { partesDeSuma } from '../../shared/utilidades/pago-mixto.js';

/**
 * Arqueo de caja de un día: cuánto se vendió, cuánto se ganó y cómo se cobró.
 *
 * - Ganancia = solo productos: importe vendido (ya con descuento) − cantidad × costo.
 * - Los servicios se informan aparte; no entran en la ganancia.
 * - Efectivo = lo que debe quedar en caja (el cambio ya está descontado).
 * - Las ventas anuladas no suman; se informan aparte.
 */
@Injectable()
export class CajaService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * De qué caja es el arqueo. El administrador ve todo el día (o una caja si la elige); los demás
   * solo sus propias cajas: la abierta o, si no tiene, la última del día. null = todo el día.
   * Una caja con id 0 no existe: el arqueo sale en cero (usuario sin caja ese día).
   */
  private async cajaDelArqueo({ fecha, turnoId }: ArqueoQuery, usuario: UsuarioSesion) {
    const incluir = { usuario: { select: { id: true, nombre: true } } } as const;
    if (turnoId) {
      const turno = await this.prisma.cajaTurno.findUnique({ where: { id: turnoId }, include: incluir });
      if (!turno) throw new NotFoundException('Caja no encontrada');
      if (!usuario.esAdmin && turno.usuarioId !== usuario.id) throw new ForbiddenException('Solo puedes ver el arqueo de tus propias cajas.');
      return turno;
    }
    if (usuario.esAdmin) return null;
    const abierta = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null }, include: incluir });
    if (abierta) return abierta;
    const delDia = await this.prisma.cajaTurno.findFirst({
      where: { usuarioId: usuario.id, abiertaEn: { gte: inicioDelDia(fecha), lt: inicioDelDia(fecha, 1) } },
      orderBy: { id: 'desc' },
      include: incluir,
    });
    return delDia ?? { id: 0, usuarioId: usuario.id, abiertaEn: null, cerradaEn: null, usuario: { id: usuario.id, nombre: usuario.nombre } };
  }

  /**
   * Condiciones del arqueo (las mismas para el resumen y para el detalle de cada monto).
   * Con una caja elegida, todo se toma por el id de la caja (no por fecha) y no se filtra por vendedor.
   */
  private async filtros(query: ArqueoQuery, usuario: UsuarioSesion) {
    const caja = await this.cajaDelArqueo(query, usuario);
    const porCaja = caja !== null;
    const turnoId = caja?.id ?? 0;
    const usuarioId = porCaja ? undefined : query.usuarioId;
    const rango = { gte: inicioDelDia(query.fecha), lt: inicioDelDia(query.fecha, 1) };
    const delDia: Prisma.VentaWhereInput = porCaja ? { activo: true, turnoId } : { activo: true, fecha: rango };
    return {
      caja,
      usuarioId,
      delDia,
      filtro: { ...delDia, ...(usuarioId ? { usuarioId } : {}) } as Prisma.VentaWhereInput,
      delDiaGastos: (porCaja ? { anulado: false, turnoId } : { anulado: false, fecha: rango, ...(usuarioId ? { usuarioId } : {}) }) as Prisma.GastoWhereInput,
      whereIngresos: (porCaja ? { anulado: false, turnoId } : { anulado: false, fecha: rango, ...(usuarioId ? { usuarioId } : {}) }) as Prisma.OtroIngresoWhereInput,
      whereFondos: (porCaja ? { id: turnoId } : { abiertaEn: rango, ...(usuarioId ? { usuarioId } : {}) }) as Prisma.CajaTurnoWhereInput,
      whereCompras: (porCaja ? { anulada: false, turnoId } : { anulada: false, fecha: rango }) as Prisma.CompraWhereInput,
      whereComprasCaja: (porCaja
        ? { anulada: false, turnoId }
        : { anulada: false, turno: { abiertaEn: rango, ...(usuarioId ? { usuarioId } : {}) } }) as Prisma.CompraWhereInput,
    };
  }

  async arqueo(query: ArqueoQuery, usuario: UsuarioSesion) {
    return this.resumir(this.prisma, query.fecha, await this.filtros(query, usuario));
  }

  // Una misma lectura para los totales y los movimientos, aunque se venda mientras se imprime.
  async arqueoDetallado(query: ArqueoQuery, usuario: UsuarioSesion) {
    const f = await this.filtros(query, usuario);
    return this.prisma.$transaction(async (db) => {
      const resumen = await this.resumir(db, query.fecha, f);
      const tablas: (DetalleArqueo & { tipo: 'fondos' | 'ventas' | 'ingresos' | 'gastos' | 'compras' })[] = [];
      const agregar = async (tipo: Exclude<(typeof tablas)[number]['tipo'], 'fondos' | 'ventas'>) => {
        tablas.push({ tipo, ...await this.tablaDetalle(db, f, tipo) });
      };
      if (resumen.resumen.ingresos.fondo.cajas > 1 && Number(resumen.resumen.ingresos.fondo.total) > 0) {
        const fondos = await db.cajaTurno.findMany({
          where: f.whereFondos, orderBy: { id: 'asc' },
          select: { id: true, usuario: { select: { nombre: true } }, montoInicialCentavos: true, montoInicialQrCentavos: true },
        });
        tablas.push({
          tipo: 'fondos', titulo: 'Fondos iniciales por caja',
          columnas: [{ titulo: 'Caja' }, { titulo: 'Responsable' }, { titulo: 'Efectivo', derecha: true },
            { titulo: 'QR', derecha: true }, { titulo: 'Total (Bs)', derecha: true }],
          filas: fondos.map((c) => [String(c.id).padStart(5, '0'), c.usuario.nombre, aMonto(c.montoInicialCentavos),
            aMonto(c.montoInicialQrCentavos), aMonto(c.montoInicialCentavos + c.montoInicialQrCentavos)]),
          total: resumen.resumen.ingresos.fondo.total,
        });
      }
      if (resumen.ventas) {
        const ventas = await db.venta.findMany({
          where: { ...f.filtro, anulada: false }, orderBy: { id: 'asc' },
          select: { id: true, fecha: true, pagoQrCentavos: true, pagoEfectivoCentavos: true, totalCentavos: true },
        });
        tablas.push({
          tipo: 'ventas', titulo: 'Ventas',
          columnas: [{ titulo: 'Ticket' }, { titulo: 'Fecha y hora' }, { titulo: 'QR recibido', derecha: true },
            { titulo: 'Efectivo recibido', derecha: true }, { titulo: 'Total (Bs)', derecha: true }],
          filas: ventas.map((v) => [String(v.id).padStart(6, '0'), hora(v.fecha), aMonto(v.pagoQrCentavos),
            aMonto(v.pagoEfectivoCentavos), aMonto(v.totalCentavos)]),
          total: resumen.total,
        });
      }
      if (resumen.otrosIngresos.cantidad) await agregar('ingresos');
      if (resumen.gastos.cantidad) await agregar('gastos');
      if (resumen.comprasCaja.cantidad) await agregar('compras');
      const cierre = f.caja && 'contadoCentavos' in f.caja ? f.caja : null;
      return { resumen, tablas, contado: cierre?.cerradaEn ? cierre.contadoCentavos : query.contado ?? null };
    });
  }

  private async resumir(db: Prisma.TransactionClient, fecha: string, filtros: FiltrosArqueo) {
    const { caja, usuarioId, delDia, filtro, delDiaGastos, whereIngresos, whereFondos, whereCompras, whereComprasCaja } = filtros;
    const [ventas, detalles, anuladas, todasDelDia, compras, gastos, fondos, otrosIngresos, comprasCaja, ultimoTicket] = await Promise.all([
      db.venta.findMany({
        where: { ...filtro, anulada: false },
        select: { totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true },
      }),
      db.detalleVenta.findMany({
        where: { venta: { ...filtro, anulada: false } },
        select: {
          cantidad: true,
          unidades: true,
          totalCentavos: true,
          descuentoCentavos: true,
          costoCentavos: true,
          servicioId: true,
          loteId: true,
          descripcion: true,
        },
      }),
      db.venta.aggregate({ where: { ...filtro, anulada: true }, _count: true, _sum: { totalCentavos: true } }),
      // Para el selector y el cuadro "por vendedor" se usan todas las ventas del día.
      db.venta.findMany({
        where: { ...delDia, anulada: false },
        select: { totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true, usuario: { select: { id: true, nombre: true } } },
      }),
      db.compra.aggregate({ where: whereCompras, _count: true, _sum: { totalCentavos: true } }),
      db.gasto.findMany({ where: delDiaGastos, select: { montoCentavos: true, montoQrCentavos: true, categoria: { select: { nombre: true } } } }),
      // Fondo de cambio de las cajas abiertas ese día (efectivo que ya estaba en el cajón).
      db.cajaTurno.aggregate({ where: whereFondos, _sum: { montoInicialCentavos: true, montoInicialQrCentavos: true }, _count: true }),
      db.otroIngreso.aggregate({
        where: whereIngresos,
        _sum: { montoCentavos: true, montoQrCentavos: true },
        _count: true,
      }),
      // Compras pagadas desde las cajas de ese día ("Descontar de caja"): efectivo del cajón y/o cuenta QR.
      db.compra.aggregate({
        where: whereComprasCaja,
        _count: true,
        _sum: { pagoEfectivoCentavos: true, pagoQrCentavos: true },
      }),
      // El ticket impreso usa la última venta del turno, incluso si se anuló.
      caja?.id ? db.venta.findFirst({
        where: { turnoId: caja.id }, orderBy: { id: 'desc' }, select: { id: true },
      }) : null,
    ]);

    let productos = 0, costo = 0, servicios = 0, descuentos = 0, unidades = 0, lineasSinCosto = 0;
    const porServicio = new Map<string, { cantidad: number; total: number }>();
    for (const d of detalles) {
      descuentos += d.descuentoCentavos;
      if (d.servicioId) {
        servicios += d.totalCentavos;
        const s = porServicio.get(d.descripcion) ?? { cantidad: 0, total: 0 };
        s.cantidad += d.cantidad;
        s.total += d.totalCentavos;
        porServicio.set(d.descripcion, s);
      } else {
        productos += d.totalCentavos;
        costo += d.cantidad * d.costoCentavos;
        unidades += d.unidades || d.cantidad;
        if (d.costoCentavos === 0) lineasSinCosto++;
      }
    }

    const total = ventas.reduce((s, v) => s + v.totalCentavos, 0);
    const efectivo = ventas.reduce((s, v) => s + v.pagoEfectivoCentavos, 0);
    const qr = ventas.reduce((s, v) => s + v.pagoQrCentavos, 0);
    const gananciaProductos = productos - costo;
    const gastosTotal = gastos.reduce((s, g) => s + g.montoCentavos, 0);
    // Efectivo y QR de cada gasto (un mixto aporta a los dos)
    const gastosQr = gastos.reduce((s, g) => s + g.montoQrCentavos, 0);
    const gastosEfectivo = gastosTotal - gastosQr;
    const fondo = fondos._sum.montoInicialCentavos ?? 0;
    const comprasEfectivo = comprasCaja._sum.pagoEfectivoCentavos ?? 0;
    const comprasQr = comprasCaja._sum.pagoQrCentavos ?? 0;
    const fondoQr = fondos._sum.montoInicialQrCentavos ?? 0;
    const partesIngresos = partesDeSuma(otrosIngresos._sum);
    const ingresosEfectivo = partesIngresos.efectivo;
    const ingresosQr = partesIngresos.qr;
    const ingresosTotal = partesIngresos.total;
    const ingresosCantidad = otrosIngresos._count;
    // Lo que debería haber en la cuenta QR (referencia)
    const qrEnCuenta = fondoQr + qr + ingresosQr - gastosQr - comprasQr;
    const porCategoria = new Map<string, { cantidad: number; total: number }>();
    for (const g of gastos) {
      const c = porCategoria.get(g.categoria.nombre) ?? { cantidad: 0, total: 0 };
      c.cantidad++;
      c.total += g.montoCentavos;
      porCategoria.set(g.categoria.nombre, c);
    }

    const vendedores = new Map<number, { id: number; nombre: string; ventas: number; total: number; efectivo: number; qr: number }>();
    for (const v of todasDelDia) {
      const x = vendedores.get(v.usuario.id) ?? { id: v.usuario.id, nombre: v.usuario.nombre, ventas: 0, total: 0, efectivo: 0, qr: 0 };
      x.ventas++;
      x.total += v.totalCentavos;
      x.efectivo += v.pagoEfectivoCentavos;
      x.qr += v.pagoQrCentavos;
      vendedores.set(v.usuario.id, x);
    }

    return {
      fecha,
      usuarioId: usuarioId ?? null,
      // Caja del arqueo; null = todo el día (solo el administrador)
      caja: caja
        ? { id: caja.id, usuario: caja.usuario, ultimoTicket: ultimoTicket?.id ?? null, abiertaEn: caja.abiertaEn?.toISOString() ?? null, cerradaEn: caja.cerradaEn?.toISOString() ?? null }
        : null,
      ventas: ventas.length,
      unidades,
      total: aMonto(total),
      productos: aMonto(productos),
      servicios: aMonto(servicios),
      descuentos: aMonto(descuentos),
      efectivo: aMonto(efectivo),
      qr: aMonto(qr),
      costo: aMonto(costo),
      gananciaProductos: aMonto(gananciaProductos),
      // Solo productos; los servicios no suman.
      ganancia: aMonto(gananciaProductos),
      // % de ganancia sobre lo vendido en productos
      margen: productos > 0 ? Math.round((gananciaProductos / productos) * 1000) / 10 : 0,
      // Líneas de productos vendidas de lotes sin costo cargado: su ganancia sale inflada.
      lineasSinCosto,
      anuladas: { cantidad: anuladas._count, total: aMonto(anuladas._sum.totalCentavos ?? 0) },
      compras: { cantidad: compras._count, total: aMonto(compras._sum.totalCentavos ?? 0) },
      // Compras pagadas con efectivo de la caja (restan del efectivo del cajón).
      comprasCaja: { cantidad: comprasCaja._count, total: aMonto(comprasEfectivo), qr: aMonto(comprasQr) },
      // Cuenta QR (referencia): saldo al abrir las cajas + entradas QR − salidas QR
      qrEnCuenta: aMonto(qrEnCuenta),
      // Gastos del día: los de efectivo salieron de la caja.
      gastos: {
        cantidad: gastos.length,
        total: aMonto(gastosTotal),
        efectivo: aMonto(gastosEfectivo),
        otros: aMonto(gastosTotal - gastosEfectivo),
        porCategoria: [...porCategoria.entries()].map(([nombre, c]) => ({ nombre, cantidad: c.cantidad, total: aMonto(c.total) })).sort((a, b) => Number(b.total) - Number(a.total)),
      },
      // Efectivo que debe haber de lo vendido hoy, ya descontados los gastos pagados con efectivo.
      efectivoNeto: aMonto(efectivo - gastosEfectivo - comprasEfectivo),
      // Ganancia de productos después de gastos (servicios no entran).
      gananciaNeta: aMonto(gananciaProductos - gastosTotal),
      // Otros ingresos del día (los de efectivo entraron a la caja).
      otrosIngresos: { cantidad: ingresosCantidad, total: aMonto(ingresosTotal), efectivo: aMonto(ingresosEfectivo) },
      // Efectivo que debe haber en el cajón: fondo + cobrado en efectivo + otros ingresos en efectivo − gastos en efectivo.
      efectivoEnCaja: aMonto(fondo + efectivo + ingresosEfectivo - gastosEfectivo - comprasEfectivo),
      // Ingresos y egresos del día que afectan el arqueo (árbol del resumen).
      resumen: {
        ingresos: {
          total: aMonto(fondo + fondoQr + total + ingresosTotal),
          fondo: { total: aMonto(fondo + fondoQr), efectivo: aMonto(fondo), qr: aMonto(fondoQr), cajas: fondos._count },
          ventas: { total: aMonto(total), efectivo: aMonto(efectivo), qr: aMonto(qr), productos: aMonto(productos), servicios: aMonto(servicios) },
          otros: { total: aMonto(ingresosTotal), efectivo: aMonto(ingresosEfectivo), qr: aMonto(ingresosQr) },
          descuentos: aMonto(descuentos),
        },
        egresos: {
          total: aMonto(gastosTotal + comprasEfectivo + comprasQr),
          gastos: { total: aMonto(gastosTotal), efectivo: aMonto(gastosEfectivo), qr: aMonto(gastosQr) },
          compras: { cantidad: comprasCaja._count, total: aMonto(comprasEfectivo + comprasQr), efectivo: aMonto(comprasEfectivo), qr: aMonto(comprasQr) },
        },
        saldo: {
          total: aMonto(fondo + fondoQr + total + ingresosTotal - gastosTotal - comprasEfectivo - comprasQr),
          efectivo: aMonto(fondo + efectivo + ingresosEfectivo - gastosEfectivo - comprasEfectivo),
          cuentas: aMonto(qrEnCuenta),
        },
      },
      porServicio: [...porServicio.entries()]
        .map(([nombre, s]) => ({ nombre, cantidad: s.cantidad, total: aMonto(s.total) }))
        .sort((a, b) => Number(b.total) - Number(a.total)),
      porVendedor: [...vendedores.values()]
        .sort((a, b) => b.total - a.total)
        .map((v) => ({ ...v, total: aMonto(v.total), efectivo: aMonto(v.efectivo), qr: aMonto(v.qr) })),
    };
  }

  /**
   * Detalle de un monto del arqueo (solo consulta): la lista que hay detrás de cada número del árbol.
   * Usa los mismos filtros que el resumen (caja elegida o todo el día, y los permisos).
   */
  async detalle(query: DetalleArqueoQuery, usuario: UsuarioSesion): Promise<DetalleArqueo> {
    return this.tablaDetalle(this.prisma, await this.filtros(query, usuario), query.tipo, LIMITE_DETALLE);
  }

  private async tablaDetalle(db: Prisma.TransactionClient, f: FiltrosArqueo, tipo: DetalleArqueoQuery['tipo'], take?: number): Promise<DetalleArqueo> {
    const n = (id: number) => String(id).padStart(6, '0');
    const pago = (m: string, ef: number, qr: number) => (m === 'mixto' || (ef > 0 && qr > 0) ? `Mixto (ef. ${aMonto(ef)} + QR ${aMonto(qr)})` : qr > 0 ? 'QR' : 'Efectivo');
    switch (tipo) {
      case 'ventas':
      case 'anuladas': {
        const ventas = await db.venta.findMany({
          where: { ...f.filtro, anulada: tipo === 'anuladas' },
          include: { cliente: { select: { nombre: true } }, usuario: { select: { nombre: true } } },
          orderBy: { id: 'asc' },
          take,
        });
        return {
          titulo: tipo === 'ventas' ? 'Ventas' : 'Ventas anuladas (no suman)',
          columnas: [{ titulo: 'Ticket' }, { titulo: 'Hora' }, { titulo: 'Cliente' }, { titulo: 'Vendedor' }, { titulo: 'Pago' }, { titulo: 'Total (Bs)', derecha: true }],
          filas: ventas.map((v) => [n(v.id), hora(v.fecha), v.cliente.nombre, v.usuario.nombre, pago('', v.pagoEfectivoCentavos, v.pagoQrCentavos), aMonto(v.totalCentavos)]),
          total: aMonto(ventas.reduce((s, v) => s + v.totalCentavos, 0)),
        };
      }
      case 'productos':
      case 'servicios': {
        const detalles = await db.detalleVenta.findMany({
          where: { venta: { ...f.filtro, anulada: false }, ...(tipo === 'servicios' ? { servicioId: { not: null } } : { servicioId: null }) },
          select: { descripcion: true, cantidad: true, unidades: true, totalCentavos: true },
        });
        const grupos = new Map<string, { cantidad: number; total: number }>();
        for (const d of detalles) {
          const g = grupos.get(d.descripcion) ?? { cantidad: 0, total: 0 };
          g.cantidad += tipo === 'servicios' ? d.cantidad : d.unidades || d.cantidad;
          g.total += d.totalCentavos;
          grupos.set(d.descripcion, g);
        }
        const filas = [...grupos.entries()].sort((a, b) => b[1].total - a[1].total);
        return {
          titulo: tipo === 'servicios' ? 'Servicios cobrados' : 'Productos vendidos',
          columnas: [{ titulo: tipo === 'servicios' ? 'Servicio' : 'Producto' }, { titulo: tipo === 'servicios' ? 'Cantidad' : 'Unidades', derecha: true }, { titulo: 'Total (Bs)', derecha: true }],
          filas: filas.map(([nombre, g]) => [nombre, String(g.cantidad), aMonto(g.total)]),
          total: aMonto(filas.reduce((s, [, g]) => s + g.total, 0)),
        };
      }
      case 'gastos': {
        const gastos = await db.gasto.findMany({
          where: f.delDiaGastos,
          include: { categoria: { select: { nombre: true } }, usuario: { select: { nombre: true } } },
          orderBy: { id: 'asc' },
          take,
        });
        return {
          titulo: 'Gastos',
          columnas: [{ titulo: 'Hora' }, { titulo: 'Categoría' }, { titulo: 'Descripción' }, { titulo: 'Pago' }, { titulo: 'Registró' }, { titulo: 'Monto (Bs)', derecha: true }],
          filas: gastos.map((g) => [hora(g.fecha), g.categoria.nombre, g.descripcion, pago(g.metodo, g.montoCentavos - g.montoQrCentavos, g.montoQrCentavos), g.usuario.nombre, aMonto(g.montoCentavos)]),
          total: aMonto(gastos.reduce((s, g) => s + g.montoCentavos, 0)),
        };
      }
      case 'ingresos': {
        const ingresos = await db.otroIngreso.findMany({
          where: f.whereIngresos,
          include: { categoria: { select: { nombre: true } }, usuario: { select: { nombre: true } } },
          orderBy: { id: 'asc' },
          take,
        });
        return {
          titulo: 'Otros ingresos',
          columnas: [{ titulo: 'Hora' }, { titulo: 'Categoría' }, { titulo: 'Descripción' }, { titulo: 'Recibido' }, { titulo: 'Registró' }, { titulo: 'Monto (Bs)', derecha: true }],
          filas: ingresos.map((g) => [hora(g.fecha), g.categoria.nombre, g.descripcion, pago(g.metodo, g.montoCentavos - g.montoQrCentavos, g.montoQrCentavos), g.usuario.nombre, aMonto(g.montoCentavos)]),
          total: aMonto(ingresos.reduce((s, g) => s + g.montoCentavos, 0)),
        };
      }
      case 'compras': {
        const compras = await db.compra.findMany({
          where: f.whereComprasCaja,
          include: { proveedor: { select: { nombre: true } }, usuario: { select: { nombre: true } } },
          orderBy: { id: 'asc' },
          take,
        });
        return {
          titulo: 'Compras pagadas de la caja',
          columnas: [{ titulo: 'Compra' }, { titulo: 'Fecha' }, { titulo: 'Proveedor' }, { titulo: 'Pago' }, { titulo: 'Registró' }, { titulo: 'Total (Bs)', derecha: true }],
          filas: compras.map((c) => [String(c.id).padStart(5, '0'), hora(c.fecha), c.proveedor?.nombre ?? '—', pago(c.metodoPago, c.pagoEfectivoCentavos, c.pagoQrCentavos), c.usuario.nombre, aMonto(c.totalCentavos)]),
          total: aMonto(compras.reduce((s, c) => s + c.totalCentavos, 0)),
        };
      }
    }
  }
}

const hora = (d: Date) => d.toLocaleString('es-BO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

type FiltrosArqueo = Awaited<ReturnType<CajaService['filtros']>>;

/** Máximo de filas en un detalle (un día normal no llega). */
const LIMITE_DETALLE = 1000;

/** Tabla de consulta que abre cada monto del arqueo. */
export interface DetalleArqueo {
  titulo: string;
  columnas: { titulo: string; derecha?: boolean }[];
  filas: string[][];
  total: string;
}

function inicioDelDia(fecha: string, sumarDias = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + sumarDias);
}

