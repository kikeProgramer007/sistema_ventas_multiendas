import { Injectable } from '@nestjs/common';
import { ReportesService } from './reportes.service.js';
import { ConfiguracionService } from '../../sistema/configuracion/configuracion.service.js';
import { DocumentoCarta } from '../../shared/utilidades/pdf/documento-carta.js';
import type { AnioQuery, PeriodoQuery } from './reportes.schemas.js';

// Más de este número de días: en "ventas por día" solo se listan los días con ventas.
const MAX_DIAS_COMPLETOS = 31;

/** Reportes imprimibles en PDF tamaño carta. Usa los mismos datos que la pantalla de reportes. */
@Injectable()
export class ReportesPdfService {
  constructor(
    private readonly reportes: ReportesService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  /** Logo de la farmacia para el encabezado del PDF (null si no tiene). */
  private async logo() {
    return (await this.configuracion.logo())?.datos ?? null;
  }

  async ventas(periodo: PeriodoQuery, generadoPor: string): Promise<Buffer> {
    const [datos, farmacia] = await Promise.all([this.reportes.ventas(periodo), this.configuracion.obtener()]);
    const { resumen: r } = datos;
    const pdf = new DocumentoCarta({
      farmacia,
      logo: await this.logo(),
      titulo: 'Reporte de ventas',
      subtitulo: periodo.desde === periodo.hasta ? `Día ${fechaLarga(periodo.desde)}` : `Del ${fechaLarga(periodo.desde)} al ${fechaLarga(periodo.hasta)}`,
      generadoPor,
    });

    pdf.resumen([
      { etiqueta: 'Total vendido', valor: `Bs ${miles(r.total)}` },
      { etiqueta: 'Ventas', valor: String(r.ventas) },
      { etiqueta: 'Ticket promedio', valor: `Bs ${miles(r.ticketPromedio)}` },
      { etiqueta: 'Unidades vendidas', valor: String(r.unidades) },
      { etiqueta: 'Descuentos', valor: `Bs ${miles(r.descuentos)}` },
      { etiqueta: 'Ventas anuladas', valor: r.anuladas ? `${r.anuladas} (Bs ${miles(r.totalAnulado)})` : '0' },
    ]);

    if (r.ventas === 0) {
      pdf.parrafo('No hubo ventas en este período.');
      return pdf.terminar();
    }

    const completos = datos.porDia.length <= MAX_DIAS_COMPLETOS;
    const dias = completos ? datos.porDia : datos.porDia.filter((d) => d.ventas > 0);
    pdf.seccion('Ventas por día', completos ? undefined : 'Solo se muestran los días con ventas.');
    pdf.tabla(
      [
        { titulo: 'Fecha', ancho: 0.5 },
        { titulo: 'Ventas', ancho: 0.2, alinear: 'right' },
        { titulo: 'Total (Bs)', ancho: 0.3, alinear: 'right' },
      ],
      dias.map((d) => [fechaLarga(d.fecha), String(d.ventas), miles(d.total)]),
      ['Total', String(r.ventas), miles(r.total)],
    );

    pdf.seccion('Productos más vendidos', `Los ${datos.productos.length} productos con mayor importe vendido.`);
    pdf.tabla(
      [
        { titulo: '#', ancho: 0.06, alinear: 'right' },
        { titulo: 'Código', ancho: 0.16 },
        { titulo: 'Producto', ancho: 0.46 },
        { titulo: 'Unidades', ancho: 0.14, alinear: 'right' },
        { titulo: 'Total (Bs)', ancho: 0.18, alinear: 'right' },
      ],
      datos.productos.map((p, i) => [String(i + 1), p.codigo, p.descripcion, String(p.unidades), miles(p.total)]),
    );

    pdf.seccion('Ventas por vendedor');
    pdf.tabla(
      [
        { titulo: 'Vendedor', ancho: 0.4 },
        { titulo: 'Ventas', ancho: 0.15, alinear: 'right' },
        { titulo: '% del total', ancho: 0.2, alinear: 'right' },
        { titulo: 'Total (Bs)', ancho: 0.25, alinear: 'right' },
      ],
      datos.vendedores.map((v) => [v.nombre, String(v.ventas), porcentaje(v.totalCentavos, centavos(r.total)), miles(v.total)]),
      ['Total', String(r.ventas), '100 %', miles(r.total)],
    );

    return pdf.terminar();
  }

  async inventario(generadoPor: string): Promise<Buffer> {
    const [datos, vencimientos, faltantes, farmacia] = await Promise.all([
      this.reportes.inventario(),
      this.reportes.vencimientos(),
      this.reportes.faltantes(),
      this.configuracion.obtener(),
    ]);
    const r = datos.resumen;
    const pdf = new DocumentoCarta({
      farmacia,
      logo: await this.logo(),
      titulo: 'Reporte de inventario',
      subtitulo: `Situación al ${new Date().toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' })}`,
      generadoPor,
    });

    pdf.resumen([
      { etiqueta: 'Valor a precio de venta', valor: `Bs ${miles(r.valor)}` },
      { etiqueta: 'Valor a costo', valor: `Bs ${miles(r.costo)}` },
      { etiqueta: 'Productos activos', valor: String(r.productos) },
      { etiqueta: 'Unidades en stock', valor: String(r.unidades) },
      { etiqueta: 'Agotados / stock bajo', valor: `${r.sinStock} / ${r.stockBajo}` },
      { etiqueta: 'Con lotes vencidos', valor: String(r.vencidos) },
      { etiqueta: `Por vencer (${r.diasPorVencer} días)`, valor: String(r.porVencer) },
    ]);

    this.tablaVencimientos(pdf, vencimientos);

    pdf.seccion('Agotados y con stock bajo', 'Productos con stock igual o menor a su stock mínimo.');
    if (faltantes.length === 0) pdf.parrafo('Todos los productos tienen stock suficiente.');
    else
      pdf.tabla(
        [
          { titulo: 'Código', ancho: 0.15 },
          { titulo: 'Producto', ancho: 0.4 },
          { titulo: 'Laboratorio', ancho: 0.17 },
          { titulo: 'Stock', ancho: 0.09, alinear: 'right' },
          { titulo: 'Mínimo', ancho: 0.09, alinear: 'right' },
          { titulo: 'Estado', ancho: 0.1 },
        ],
        faltantes.map((f) => [f.codigo, f.descripcion, f.laboratorio, String(f.existencia), String(f.stockMinimo), f.estado === 'agotado' ? 'AGOTADO' : 'Bajo']),
      );

    pdf.seccion('Inventario por tipo de producto', 'Valor calculado a precio de venta.');
    pdf.tabla(
      [
        { titulo: 'Tipo', ancho: 0.4 },
        { titulo: 'Productos', ancho: 0.15, alinear: 'right' },
        { titulo: 'Unidades', ancho: 0.2, alinear: 'right' },
        { titulo: 'Valor (Bs)', ancho: 0.25, alinear: 'right' },
      ],
      datos.porTipo.map((t) => [t.tipo, String(t.productos), String(t.unidades), miles(t.valor)]),
      ['Total', String(r.productos), String(r.unidades), miles(r.valor)],
    );

    return pdf.terminar();
  }

  /** Ventas mes a mes de un año (imprimible). */
  async mensual(query: AnioQuery, conGanancia: boolean, generadoPor: string): Promise<Buffer> {
    const [datos, farmacia] = await Promise.all([this.reportes.mensual(query, conGanancia), this.configuracion.obtener()]);
    const t = datos.totales;
    const pdf = new DocumentoCarta({ farmacia, logo: await this.logo(), titulo: `Ventas por mes ${query.anio}`, subtitulo: 'Enero a diciembre, sin ventas anuladas', generadoPor });
    pdf.resumen([
      { etiqueta: 'Total del año', valor: `Bs ${miles(t.total)}` },
      { etiqueta: 'Ventas', valor: String(t.ventas) },
      { etiqueta: 'Ticket promedio', valor: `Bs ${miles(t.ticketPromedio)}` },
      ...(conGanancia && t.ganancia ? [{ etiqueta: 'Ganancia', valor: `Bs ${miles(t.ganancia)}` }] : [{ etiqueta: 'Servicios', valor: `Bs ${miles(t.servicios)}` }]),
    ]);
    pdf.seccion('Detalle por mes');
    const columnas = [
      { titulo: 'Mes', ancho: conGanancia ? 0.16 : 0.2 },
      { titulo: 'Ventas', ancho: 0.09, alinear: 'right' as const },
      { titulo: 'Productos', ancho: 0.13, alinear: 'right' as const },
      { titulo: 'Servicios', ancho: 0.12, alinear: 'right' as const },
      { titulo: 'Efectivo', ancho: 0.13, alinear: 'right' as const },
      { titulo: 'QR', ancho: 0.12, alinear: 'right' as const },
      ...(conGanancia ? [{ titulo: 'Ganancia', ancho: 0.12, alinear: 'right' as const }] : []),
      { titulo: 'Total', ancho: conGanancia ? 0.13 : 0.21, alinear: 'right' as const },
    ];
    const fila = (nombre: string, m: (typeof datos.meses)[number] | typeof t) => [
      nombre,
      String(m.ventas),
      miles(m.productos),
      miles(m.servicios),
      miles(m.efectivo),
      miles(m.qr),
      ...(conGanancia ? [miles(m.ganancia ?? '0.00')] : []),
      miles(m.total),
    ];
    pdf.tabla(columnas, datos.meses.map((m) => fila(MESES[m.mes - 1], m)), fila('Total', t));
    return pdf.terminar();
  }

  /** PDF solo con los lotes vencidos y por vencer (para retirar o vender primero). */
  async vencimientos(generadoPor: string): Promise<Buffer> {
    const [datos, farmacia] = await Promise.all([this.reportes.vencimientos(), this.configuracion.obtener()]);
    const pdf = new DocumentoCarta({
      farmacia,
      logo: await this.logo(),
      titulo: 'Medicamentos vencidos y por vencer',
      subtitulo: `Lotes que vencen en los próximos ${datos.diasPorVencer} días · ${new Date().toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' })}`,
      generadoPor,
    });
    this.tablaVencimientos(pdf, datos);
    return pdf.terminar();
  }

  private tablaVencimientos(pdf: DocumentoCarta, datos: Awaited<ReturnType<ReportesService['vencimientos']>>) {
    pdf.seccion('Lotes vencidos y por vencer', `Vencidos y los que vencen en los próximos ${datos.diasPorVencer} días, del más próximo al más lejano.`);
    if (datos.lotes.length === 0) {
      pdf.parrafo('No hay lotes vencidos ni por vencer.');
      return;
    }
    pdf.tabla(
      [
        { titulo: 'Código', ancho: 0.13 },
        { titulo: 'Producto', ancho: 0.33 },
        { titulo: 'Lote', ancho: 0.1 },
        { titulo: 'Vence', ancho: 0.13, alinear: 'center' },
        { titulo: 'Días', ancho: 0.08, alinear: 'right' },
        { titulo: 'Saldo', ancho: 0.09, alinear: 'right' },
        { titulo: 'Estado', ancho: 0.14 },
      ],
      datos.lotes.map((l) => [
        l.codigo,
        l.descripcion,
        l.numero || '—',
        fechaDma(l.vencimiento),
        String(l.diasRestantes),
        String(l.existencia),
        l.estado === 'vencido' ? 'VENCIDO' : 'Por vencer',
      ]),
      undefined,
      // Vencidos en rojo, por vencer en naranja
      (fila) => (fila[6] === 'VENCIDO' ? '#c62828' : '#d35400'),
    );
  }
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** "2026-12-10" -> "10/12/2026" */
function fechaDma(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/** "2026-11-28" -> "sáb. 28/11/2026" */
function fechaLarga(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  const fecha = new Date(a, m - 1, d);
  return `${fecha.toLocaleDateString('es-BO', { weekday: 'short' })} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`;
}

function centavos(monto: string): number {
  return Math.round(Number(monto) * 100);
}

function porcentaje(parte: number, total: number): string {
  return total ? `${((parte / total) * 100).toFixed(1)} %` : '—';
}

/** "134891.35" -> "134,891.35" (más legible impreso). */
function miles(monto: string): string {
  const [entero, decimales] = monto.split('.');
  return `${entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decimales ?? '00'}`;
}
