import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import { ConfiguracionService } from '../../sistema/configuracion/configuracion.service.js';
import { estadoLote, fechaCorta, loteConStock, referenciaVencimiento } from '../inventario/inventario.js';
import type { AnioQuery, PeriodoQuery, RotacionQuery } from './reportes.schemas.js';

@Injectable()
export class ReportesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  /** Resumen de ventas del período: totales, por día, productos más vendidos y por vendedor. */
  async ventas({ desde, hasta }: PeriodoQuery) {
    const rango = { gte: inicioDelDia(desde), lt: inicioDelDia(hasta, 1) };
    const whereVenta = { activo: true, anulada: false, fecha: rango };

    const [ventas, detalles, servicios, anuladas] = await Promise.all([
      this.prisma.venta.findMany({
        where: whereVenta,
        select: {
          fecha: true,
          totalCentavos: true,
          pagoEfectivoCentavos: true,
          pagoQrCentavos: true,
          usuario: { select: { id: true, nombre: true } },
        },
      }),
      this.prisma.detalleVenta.groupBy({
        by: ['productoId'],
        where: { venta: whereVenta, productoId: { not: null } },
        _sum: { unidades: true, totalCentavos: true, descuentoCentavos: true },
      }),
      this.prisma.detalleVenta.aggregate({
        where: { venta: whereVenta, servicioId: { not: null } },
        _sum: { totalCentavos: true, descuentoCentavos: true, cantidad: true },
      }),
      // Solo informativo: las anuladas no suman en ningún total.
      this.prisma.venta.aggregate({ where: { activo: true, anulada: true, fecha: rango }, _count: true, _sum: { totalCentavos: true } }),
    ]);

    // Ventas por día: se incluyen los días sin ventas (en 0) para que el gráfico no tenga huecos.
    const porDia = new Map(diasDelRango(desde, hasta).map((d) => [d, { ventas: 0, total: 0 }]));
    const porVendedor = new Map<number, { nombre: string; ventas: number; total: number }>();
    for (const v of ventas) {
      const dia = porDia.get(v.fecha.toLocaleDateString('en-CA'));
      if (dia) {
        dia.ventas++;
        dia.total += v.totalCentavos;
      }
      const vendedor = porVendedor.get(v.usuario.id) ?? { nombre: v.usuario.nombre, ventas: 0, total: 0 };
      vendedor.ventas++;
      vendedor.total += v.totalCentavos;
      porVendedor.set(v.usuario.id, vendedor);
    }

    const totalCentavos = ventas.reduce((s, v) => s + v.totalCentavos, 0);
    const unidades = detalles.reduce((s, d) => s + (d._sum.unidades ?? 0), 0);
    const descuentos =
      detalles.reduce((s, d) => s + (d._sum.descuentoCentavos ?? 0), 0) + (servicios._sum.descuentoCentavos ?? 0);
    const totalServicios = servicios._sum.totalCentavos ?? 0;
    const efectivo = ventas.reduce((s, v) => s + v.pagoEfectivoCentavos, 0);
    const qr = ventas.reduce((s, v) => s + v.pagoQrCentavos, 0);

    // Top 20 productos por importe vendido.
    const top = [...detalles].sort((a, b) => (b._sum.totalCentavos ?? 0) - (a._sum.totalCentavos ?? 0)).slice(0, 20);
    const productos = await this.prisma.producto.findMany({
      where: { id: { in: top.flatMap((t) => (t.productoId ? [t.productoId] : [])) } },
      select: { id: true, codigo: true, descripcion: true },
    });
    const nombre = new Map(productos.map((p) => [p.id, p]));

    return {
      periodo: { desde, hasta },
      resumen: {
        ventas: ventas.length,
        total: aMonto(totalCentavos),
        ticketPromedio: aMonto(ventas.length ? Math.round(totalCentavos / ventas.length) : 0),
        unidades,
        descuentos: aMonto(descuentos),
        productos: aMonto(totalCentavos - totalServicios),
        servicios: aMonto(totalServicios),
        cantidadServicios: servicios._sum.cantidad ?? 0,
        efectivo: aMonto(efectivo),
        qr: aMonto(qr),
        anuladas: anuladas._count,
        totalAnulado: aMonto(anuladas._sum.totalCentavos ?? 0),
      },
      porDia: [...porDia.entries()].map(([fecha, d]) => ({ fecha, ventas: d.ventas, total: aMonto(d.total), totalCentavos: d.total })),
      productos: top.map((t) => ({
        id: t.productoId ?? 0,
        codigo: nombre.get(t.productoId ?? 0)?.codigo ?? '',
        descripcion: nombre.get(t.productoId ?? 0)?.descripcion ?? '(eliminado)',
        unidades: t._sum.unidades ?? 0,
        total: aMonto(t._sum.totalCentavos ?? 0),
        totalCentavos: t._sum.totalCentavos ?? 0,
      })),
      vendedores: [...porVendedor.values()]
        .sort((a, b) => b.total - a.total)
        .map((v) => ({ nombre: v.nombre, ventas: v.ventas, total: aMonto(v.total), totalCentavos: v.total })),
    };
  }

  /** Estado actual del inventario: valor (a precio de venta y a costo), alertas y desglose por tipo. */
  async inventario() {
    const dias = await this.configuracion.diasPorVencer();
    const productos = await this.prisma.producto.findMany({
      where: { activo: true },
      select: {
        existencia: true,
        stockMinimo: true,
        precioCentavos: true,
        precioCompraCentavos: true,
        tipo: { select: { id: true, nombre: true } },
      },
    });

    const porTipo = new Map<number, { tipo: string; productos: number; unidades: number; valor: number }>();
    let valor = 0, costo = 0, unidades = 0, stockBajo = 0, sinStock = 0;
    const porVencer = 0;
    const vencidos = 0;
    for (const p of productos) {
      const valorProducto = p.existencia * p.precioCentavos;
      valor += valorProducto;
      costo += p.existencia * p.precioCompraCentavos;
      unidades += p.existencia;
      if (p.existencia === 0) sinStock++;
      else if (p.existencia <= p.stockMinimo) stockBajo++;
      const t = porTipo.get(p.tipo.id) ?? { tipo: p.tipo.nombre, productos: 0, unidades: 0, valor: 0 };
      t.productos++;
      t.unidades += p.existencia;
      t.valor += valorProducto;
      porTipo.set(p.tipo.id, t);
    }

    return {
      resumen: { productos: productos.length, unidades, valor: aMonto(valor), costo: aMonto(costo), stockBajo, sinStock, porVencer, vencidos, diasPorVencer: dias },
      porTipo: [...porTipo.values()]
        .sort((a, b) => b.valor - a.valor)
        .map((t) => ({ ...t, valor: aMonto(t.valor), valorCentavos: t.valor })),
    };
  }

  /**
   * Lotes vencidos o por vencer (uno por fila, con su saldo), del que vence antes al que vence después.
   * Es la lista para retirar o vender primero.
   */
  async vencimientos() {
    const dias = await this.configuracion.diasPorVencer();
    const ref = referenciaVencimiento(dias);
    const lotes = await this.prisma.lote.findMany({
      where: { ...loteConStock, vencimiento: { not: null, lte: ref.limite } },
      include: {
        producto: {
          select: {
            codigo: true,
            descripcion: true,
            farmacia:{include:{laboratorio:true}},repuesto:{include:{marca:true,ubicacion:true}},
            presentacion: { select: { nombreCorto: true } },
          },
        },
      },
      orderBy: [{ vencimiento: 'asc' }, { id: 'asc' }],
      take: 2000,
    });
    return {
      diasPorVencer: dias,
      lotes: lotes.map((l) => {
        const estado = estadoLote(l.vencimiento, ref);
        const vence = l.vencimiento!;
        const diasRestantes = Math.ceil((vence.getTime() - ref.hoy.getTime()) / 86_400_000);
        return {
          loteId: l.id,
          codigo: l.producto.codigo,
          descripcion: `${l.producto.descripcion} ${l.producto.presentacion.nombreCorto}`.trim(),
          laboratorio: l.producto.repuesto?.marca?.nombre??l.producto.farmacia?.laboratorio.nombre??"",
          numero: l.numero,
          vencimiento: fechaCorta(l.vencimiento)!,
          diasRestantes,
          existencia: l.existencia,
          estado: estado === 'ok' ? ('por_vencer' as const) : (estado as 'vencido' | 'por_vencer'),
        };
      }).filter((l) => l.estado === 'vencido' || l.estado === 'por_vencer'),
    };
  }

  /** Productos agotados y con stock bajo (hasta su stock mínimo). */
  async faltantes() {
    const productos = await this.prisma.producto.findMany({
      where: { activo: true, existencia: { lte: this.prisma.producto.fields.stockMinimo } },
      select: {
        codigo: true,
        descripcion: true,
        existencia: true,
        stockMinimo: true,
        presentacion: { select: { nombreCorto: true } },
        farmacia:{include:{laboratorio:true}},repuesto:{include:{marca:true,ubicacion:true}},
      },
      orderBy: [{ existencia: 'asc' }, { descripcion: 'asc' }],
      take: 2000,
    });
    return productos.map((p) => ({
      codigo: p.codigo,
      descripcion: `${p.descripcion} ${p.presentacion.nombreCorto}`.trim(),
      laboratorio: p.repuesto?.marca?.nombre??p.farmacia?.laboratorio.nombre??"",
      existencia: p.existencia,
      stockMinimo: p.stockMinimo,
      estado: p.existencia === 0 ? ('agotado' as const) : ('stock_bajo' as const),
    }));
  }

  /**
   * Hora pico: ventas por hora del día y por día de la semana (hora local de la farmacia).
   * El promedio por hora divide entre los días del período, para comparar días hábiles con fines de semana.
   */
  async horas({ desde, hasta }: PeriodoQuery) {
    const ventas = await this.prisma.venta.findMany({
      where: { activo: true, anulada: false, fecha: { gte: inicioDelDia(desde), lt: inicioDelDia(hasta, 1) } },
      select: { fecha: true, totalCentavos: true },
    });
    const dias = diasDelRango(desde, hasta);
    // Cuántas veces aparece cada día de la semana en el período (lunes = 0 … domingo = 6).
    const vecesDia = Array<number>(7).fill(0);
    for (const d of dias) vecesDia[diaSemana(inicioDelDia(d))]++;

    const matriz = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ ventas: 0, total: 0 })));
    const porHora = Array.from({ length: 24 }, () => ({ ventas: 0, total: 0 }));
    for (const v of ventas) {
      const h = v.fecha.getHours();
      const celda = matriz[diaSemana(v.fecha)][h];
      celda.ventas++;
      celda.total += v.totalCentavos;
      porHora[h].ventas++;
      porHora[h].total += v.totalCentavos;
    }

    const horas = porHora.map((x, hora) => ({
      hora,
      ventas: x.ventas,
      total: aMonto(x.total),
      totalCentavos: x.total,
      promedioVentas: Math.round((x.ventas / dias.length) * 10) / 10,
    }));
    const pico = horas.reduce((m, h) => (h.ventas > m.ventas ? h : m), horas[0]);
    const porDia = matriz.map((fila, dia) => {
      const ventasDia = fila.reduce((s, c) => s + c.ventas, 0);
      return { dia, ventas: ventasDia, promedio: vecesDia[dia] ? Math.round((ventasDia / vecesDia[dia]) * 10) / 10 : 0 };
    });
    const diaPico = porDia.reduce((m, d) => (d.promedio > m.promedio ? d : m), porDia[0]);

    return {
      periodo: { desde, hasta, dias: dias.length },
      totalVentas: ventas.length,
      pico: pico.ventas > 0 ? { hora: pico.hora, ventas: pico.ventas, promedioVentas: pico.promedioVentas } : null,
      diaPico: diaPico.ventas > 0 ? diaPico : null,
      horas,
      porDia,
      // Ventas de cada día de la semana × hora (para el mapa de calor)
      matriz: matriz.map((fila) => fila.map((c) => c.ventas)),
    };
  }

  /**
   * Rotación: qué productos se venden más en el período, cuántos días alcanza su stock
   * a ese ritmo y cuánto comprar para cubrir `objetivo` días.
   */
  async rotacion({ desde, hasta, objetivo }: RotacionQuery) {
    const dias = diasDelRango(desde, hasta).length;
    const vendidos = await this.prisma.detalleVenta.groupBy({
      by: ['productoId'],
      where: {
        productoId: { not: null },
        venta: { activo: true, anulada: false, fecha: { gte: inicioDelDia(desde), lt: inicioDelDia(hasta, 1) } },
      },
      _sum: { unidades: true, totalCentavos: true },
      _count: { ventaId: true },
    });
    const productos = await this.prisma.producto.findMany({
      where: { id: { in: vendidos.flatMap((v) => (v.productoId ? [v.productoId] : [])) } },
      select: {
        id: true,
        codigo: true,
        descripcion: true,
        existencia: true,
        stockMinimo: true,
        activo: true,
        presentacion: { select: { nombreCorto: true } },
        farmacia:{include:{laboratorio:true}},repuesto:{include:{marca:true,ubicacion:true}},
      },
    });
    const porId = new Map(productos.map((p) => [p.id, p]));

    const filas = vendidos
      .flatMap((v) => {
        const p = v.productoId ? porId.get(v.productoId) : undefined;
        if (!p) return [];
        const unidades = v._sum.unidades ?? 0;
        const porDia = unidades / dias;
        const cobertura = porDia > 0 ? Math.floor(p.existencia / porDia) : null;
        return [{
          id: p.id,
          codigo: p.codigo,
          descripcion: `${p.descripcion} ${p.presentacion.nombreCorto}`.trim(),
          laboratorio: p.repuesto?.marca?.nombre??p.farmacia?.laboratorio.nombre??"",
          activo: p.activo,
          unidades,
          ventas: v._count.ventaId,
          total: aMonto(v._sum.totalCentavos ?? 0),
          porDia: Math.round(porDia * 100) / 100,
          stock: p.existencia,
          // Días que alcanza el stock actual al ritmo de venta del período
          diasStock: cobertura,
          // Unidades a comprar para cubrir `objetivo` días de venta
          sugerido: Math.max(0, Math.ceil(porDia * objetivo - p.existencia)),
        }];
      })
      .sort((a, b) => b.unidades - a.unidades)
      .slice(0, 300);

    return { periodo: { desde, hasta, dias }, objetivo, productos: filas };
  }

  /** Ventas mes a mes de un año. La ganancia solo se incluye para quien puede verla. */
  async mensual({ anio }: AnioQuery, conGanancia: boolean) {
    // Se suma en la base (GROUP BY mes): con años de ventas es ~20 veces más rápido que traer
    // cada línea. El mes se calcula con la hora local de la farmacia.
    const desplazamiento = `${-new Date().getTimezoneOffset()} minutes`;
    const desde = fechaDb(new Date(anio, 0, 1));
    const hasta = fechaDb(new Date(anio + 1, 0, 1));
    const [porMes, detallePorMes] = await Promise.all([
      this.prisma.$queryRaw<{ mes: number; ventas: number; total: number; efectivo: number; qr: number }[]>`
        SELECT CAST(strftime('%m', fecha, ${desplazamiento}) AS INTEGER) AS mes,
               COUNT(*) AS ventas, SUM(total_centavos) AS total,
               SUM(pago_efectivo_centavos) AS efectivo, SUM(pago_qr_centavos) AS qr
        FROM venta
        WHERE activo = 1 AND anulada = 0 AND fecha >= ${desde} AND fecha < ${hasta}
        GROUP BY mes`,
      this.prisma.$queryRaw<{ mes: number; servicios: number; costo: number }[]>`
        SELECT CAST(strftime('%m', v.fecha, ${desplazamiento}) AS INTEGER) AS mes,
               SUM(CASE WHEN d.servicio_id IS NOT NULL THEN d.total_centavos ELSE 0 END) AS servicios,
               SUM(CASE WHEN d.servicio_id IS NULL THEN d.cantidad * d.costo_centavos ELSE 0 END) AS costo
        FROM detalle_venta d JOIN venta v ON v.id = d.venta_id
        WHERE v.activo = 1 AND v.anulada = 0 AND v.fecha >= ${desde} AND v.fecha < ${hasta}
        GROUP BY mes`,
    ]);

    const meses = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, ventas: 0, total: 0, servicios: 0, efectivo: 0, qr: 0, costo: 0 }));
    for (const f of porMes) {
      const m = meses[Number(f.mes) - 1];
      m.ventas = Number(f.ventas);
      m.total = Number(f.total);
      m.efectivo = Number(f.efectivo);
      m.qr = Number(f.qr);
    }
    for (const f of detallePorMes) {
      const m = meses[Number(f.mes) - 1];
      m.servicios = Number(f.servicios);
      m.costo = Number(f.costo);
    }

    const formatear = (m: (typeof meses)[number]) => ({
      ventas: m.ventas,
      total: aMonto(m.total),
      totalCentavos: m.total,
      productos: aMonto(m.total - m.servicios),
      servicios: aMonto(m.servicios),
      efectivo: aMonto(m.efectivo),
      qr: aMonto(m.qr),
      ticketPromedio: aMonto(m.ventas ? Math.round(m.total / m.ventas) : 0),
      ...(conGanancia ? { ganancia: aMonto(m.total - m.costo) } : {}),
    });
    const suma = meses.reduce(
      (t, m) => ({ ...t, ventas: t.ventas + m.ventas, total: t.total + m.total, servicios: t.servicios + m.servicios, efectivo: t.efectivo + m.efectivo, qr: t.qr + m.qr, costo: t.costo + m.costo }),
      { mes: 0, ventas: 0, total: 0, servicios: 0, efectivo: 0, qr: 0, costo: 0 },
    );
    return { anio, conGanancia, meses: meses.map((m) => ({ mes: m.mes, ...formatear(m) })), totales: formatear(suma) };
  }
}

/** Medianoche local del día (+N días). */
function inicioDelDia(fecha: string, sumarDias = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + sumarDias);
}

/** Todos los días del rango como "aaaa-mm-dd". */
function diasDelRango(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  for (let d = inicioDelDia(desde); d < inicioDelDia(hasta, 1); d.setDate(d.getDate() + 1)) {
    dias.push(d.toLocaleDateString('en-CA'));
  }
  return dias;
}

/** Día de la semana con lunes = 0 … domingo = 6. */
function diaSemana(fecha: Date): number {
  return (fecha.getDay() + 6) % 7;
}

/** Fecha en el formato en que Prisma la guarda en SQLite (para comparar en SQL directo). */
function fechaDb(fecha: Date): string {
  return fecha.toISOString().replace('Z', '+00:00');
}
