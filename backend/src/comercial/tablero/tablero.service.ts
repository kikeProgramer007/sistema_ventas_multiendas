import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { aMonto } from '../../shared/utilidades/dinero.js';

// GET /api/tablero/ventas?alcance=caja           -> flujo de la caja abierta (predeterminado)
// GET /api/tablero/ventas?alcance=periodo&desde=2026-11-01&hasta=2026-11-30
export const tableroVentasSchema = z
  .object({
    alcance: z.enum(['caja', 'periodo'], { error: 'Alcance no válido' }).optional().default('caja'),
    desde: z.iso.date('Fecha no válida').optional(),
    hasta: z.iso.date('Fecha no válida').optional(),
  })
  .refine((q) => q.alcance === 'caja' || (q.desde && q.hasta), { message: 'Elige el período (desde y hasta)', path: ['desde'] })
  .refine((q) => !q.desde || !q.hasta || q.desde <= q.hasta, { message: '"Desde" no puede ser posterior a "hasta"', path: ['hasta'] });
export type TableroVentasQuery = z.infer<typeof tableroVentasSchema>;

// El gráfico de formas de pago reparte cada venta por lo cobrado: una venta mixta suma su parte
// en efectivo a "Efectivo" y su parte por QR a "QR" (cuenta como venta en ambos y como mixta).
type Metodo = 'efectivo' | 'qr';
const MAXIMO_DIAS = 366;

const inicioDia = (iso: string, sumar = 0) => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d + sumar);
};
const isoLocal = (f: Date) => f.toLocaleDateString('en-CA');

/** Datos de los gráficos del inicio. */
@Injectable()
export class TableroService {
  constructor(private readonly prisma: PrismaService) {}

  async ventas(query: TableroVentasQuery, usuario: UsuarioSesion) {
    // Con permiso de ventas: todas las cajas y cualquier período. Sin él (vendedor): solo lo suyo y su caja.
    const verTodo = usuario.esAdmin || usuario.permisos.includes('ventas') || usuario.permisos.includes('arqueo');
    const alcance = verTodo ? query.alcance : 'caja';
    const base: Prisma.VentaWhereInput = { activo: true, ...(verTodo ? {} : { usuarioId: usuario.id }) };
    const ahora = new Date();

    let filtro: Prisma.VentaWhereInput;
    let desde: Date;
    let hasta: Date;
    let contexto: { tipo: 'caja' | 'periodo' | 'hoy'; cajas: { id: number; usuario: string; abiertaEn: string; fondo: string }[]; aviso?: string };

    if (alcance === 'caja') {
      const propia = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null }, include: { usuario: { select: { nombre: true } } } });
      const turnos = propia
        ? [propia]
        : verTodo
          ? await this.prisma.cajaTurno.findMany({ where: { cerradaEn: null }, include: { usuario: { select: { nombre: true } } }, orderBy: { abiertaEn: 'asc' } })
          : [];
      if (turnos.length) {
        filtro = { turnoId: { in: turnos.map((t) => t.id) } };
        desde = turnos.reduce((min, t) => (t.abiertaEn < min ? t.abiertaEn : min), turnos[0].abiertaEn);
        hasta = ahora;
        contexto = {
          tipo: 'caja',
          cajas: turnos.map((t) => ({ id: t.id, usuario: t.usuario.nombre, abiertaEn: t.abiertaEn.toISOString(), fondo: aMonto(t.montoInicialCentavos) })),
        };
      } else {
        // Sin caja abierta: se muestra el día de hoy.
        desde = inicioDia(isoLocal(ahora));
        hasta = ahora;
        filtro = { fecha: { gte: desde } };
        contexto = { tipo: 'hoy', cajas: [], aviso: verTodo ? 'No hay cajas abiertas: se muestran las ventas de hoy.' : 'No tienes una caja abierta: se muestran tus ventas de hoy.' };
      }
    } else {
      desde = inicioDia(query.desde!);
      const fin = inicioDia(query.hasta!, 1);
      if ((fin.getTime() - desde.getTime()) / 86_400_000 > MAXIMO_DIAS) {
        desde = new Date(fin.getTime() - MAXIMO_DIAS * 86_400_000);
      }
      hasta = fin;
      filtro = { fecha: { gte: desde, lt: fin } };
      contexto = { tipo: 'periodo', cajas: [] };
    }

    const where: Prisma.VentaWhereInput = { AND: [base, filtro] };
    const [ventas, anuladas] = await Promise.all([
      this.prisma.venta.findMany({ where: { AND: [where, { anulada: false }] }, select: { fecha: true, totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true } }),
      this.prisma.venta.count({ where: { AND: [where, { anulada: true }] } }),
    ]);

    // Serie: por hora si abarca hasta ~1 día (la caja de un turno), si no por día.
    const porHora = hasta.getTime() - desde.getTime() <= 36 * 3_600_000;
    const serie = new Map<string, { total: number; ventas: number }>();
    if (porHora) {
      const inicio = new Date(desde);
      inicio.setMinutes(0, 0, 0);
      for (let h = new Date(inicio); h <= hasta; h = new Date(h.getTime() + 3_600_000)) serie.set(claveHora(h), { total: 0, ventas: 0 });
    } else {
      for (let d = new Date(desde); d < hasta; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) serie.set(isoLocal(d), { total: 0, ventas: 0 });
    }
    const pagos: Record<Metodo, { total: number; ventas: number; mixtas: number }> = {
      efectivo: { total: 0, ventas: 0, mixtas: 0 },
      qr: { total: 0, ventas: 0, mixtas: 0 },
    };
    let total = 0;
    let efectivo = 0;
    let qr = 0;
    for (const v of ventas) {
      const clave = porHora ? claveHora(v.fecha) : isoLocal(v.fecha);
      const punto = serie.get(clave) ?? { total: 0, ventas: 0 };
      punto.total += v.totalCentavos;
      punto.ventas++;
      serie.set(clave, punto);
      const mixta = v.pagoEfectivoCentavos > 0 && v.pagoQrCentavos > 0;
      for (const [m, monto] of [['efectivo', v.pagoEfectivoCentavos], ['qr', v.pagoQrCentavos]] as const) {
        if (monto <= 0) continue;
        pagos[m].total += monto;
        pagos[m].ventas++;
        if (mixta) pagos[m].mixtas++;
      }
      total += v.totalCentavos;
      efectivo += v.pagoEfectivoCentavos;
      qr += v.pagoQrCentavos;
    }

    return {
      ...contexto,
      desde: desde.toISOString(),
      hasta: hasta.toISOString(),
      agrupado: porHora ? ('hora' as const) : ('dia' as const),
      resumen: {
        total: aMonto(total),
        ventas: ventas.length,
        ticketPromedio: aMonto(ventas.length ? Math.round(total / ventas.length) : 0),
        anuladas,
        cobradoEfectivo: aMonto(efectivo),
        cobradoQr: aMonto(qr),
      },
      serie: [...serie.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([clave, p]) => ({ clave, total: aMonto(p.total), ventas: p.ventas })),
      porPago: (Object.keys(pagos) as Metodo[]).map((m) => ({ metodo: m, total: aMonto(pagos[m].total), ventas: pagos[m].ventas, mixtas: pagos[m].mixtas })),
      tendencia: await this.tendencia(base),
    };
  }

  /** Ventas de los últimos 7 días (para las mini barras de los indicadores). */
  private async tendencia(base: Prisma.VentaWhereInput) {
    const hoy = inicioDia(isoLocal(new Date()));
    const desde = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 6);
    const ventas = await this.prisma.venta.findMany({ where: { AND: [base, { anulada: false, fecha: { gte: desde } }] }, select: { fecha: true, totalCentavos: true } });
    const dias = new Map<string, { total: number; ventas: number }>();
    for (let i = 0; i < 7; i++) dias.set(isoLocal(new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + i)), { total: 0, ventas: 0 });
    for (const v of ventas) {
      const d = dias.get(isoLocal(v.fecha));
      if (d) {
        d.total += v.totalCentavos;
        d.ventas++;
      }
    }
    return [...dias.entries()].map(([dia, d]) => ({ dia, total: aMonto(d.total), ventas: d.ventas }));
  }
}

/** "2026-11-29T14" (hora local). */
function claveHora(f: Date) {
  return `${isoLocal(f)}T${String(f.getHours()).padStart(2, '0')}`;
}
