import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { MAXIMO_FILAS, fechaTexto, filtro, type Celda, type ColumnaExport, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';
import type { ProductosVendidosQuery } from './reportes.schemas.js';

/** Una fila del reporte: lo vendido de un producto o servicio, por día y vendedor. */
interface FilaVendida {
  fecha: string; // aaaa-mm-dd
  vendedor: string;
  descripcion: string;
  tipo: 'producto' | 'servicio';
  cantidad: number;
  bruto: number; // antes del descuento (centavos)
  descuento: number;
  neto: number; // vendido (ya con descuento)
  costo: number; // solo productos
}

const NOMBRE_TIPO = { todos: null, productos: 'Solo productos', servicios: 'Solo servicios' } as const;

/**
 * Reporte de productos (y servicios) vendidos en un período, agrupado por día, vendedor y producto.
 * El costo y la ganancia solo se calculan para el administrador; la ganancia es solo de productos
 * (los servicios no tienen costo y no entran en la ganancia, igual que en el resto del sistema).
 */
@Injectable()
export class ProductosVendidosService {
  constructor(private readonly prisma: PrismaService) {}

  private async filas(query: ProductosVendidosQuery): Promise<{ filas: FilaVendida[]; recortado: boolean }> {
    const detalles = await this.prisma.detalleVenta.findMany({
      where: {
        venta: {
          activo: true,
          anulada: false,
          fecha: { gte: inicioDelDia(query.desde), lt: inicioDelDia(query.hasta, 1) },
          ...(query.usuarioIds.length ? { usuarioId: { in: query.usuarioIds } } : {}),
        },
        ...(query.tipo === 'productos' ? { servicioId: null } : query.tipo === 'servicios' ? { servicioId: { not: null } } : {}),
        ...(query.q ? { descripcion: { contains: query.q } } : {}),
      },
      select: {
        descripcion: true,
        cantidad: true,
        unidades: true,
        totalCentavos: true,
        descuentoCentavos: true,
        costoCentavos: true,
        servicioId: true,
        productoId: true,
        venta: { select: { fecha: true, usuarioId: true, usuario: { select: { nombre: true } } } },
      },
      orderBy: [{ venta: { fecha: 'asc' } }, { id: 'asc' }],
    });
    const grupos = new Map<string, FilaVendida>();
    for (const d of detalles) {
      const fecha = d.venta.fecha.toLocaleDateString('en-CA');
      const tipo = d.servicioId ? 'servicio' : 'producto';
      // Por id (dos productos pueden llamarse igual); el nombre es el que tenía al venderse.
      const clave = `${fecha}|${d.venta.usuarioId}|${tipo}|${d.servicioId ?? d.productoId ?? d.descripcion}`;
      const g = grupos.get(clave) ?? { fecha, vendedor: d.venta.usuario.nombre, descripcion: d.descripcion, tipo, cantidad: 0, bruto: 0, descuento: 0, neto: 0, costo: 0 };
      // Productos en unidades (una tira de 10 son 10); servicios por cantidad.
      g.cantidad += tipo === 'producto' ? d.unidades || d.cantidad : d.cantidad;
      g.neto += d.totalCentavos;
      g.descuento += d.descuentoCentavos;
      g.bruto += d.totalCentavos + d.descuentoCentavos;
      if (tipo === 'producto') g.costo += d.cantidad * d.costoCentavos;
      grupos.set(clave, g);
    }
    const filas = [...grupos.values()].sort(
      (a, b) => a.fecha.localeCompare(b.fecha) || a.vendedor.localeCompare(b.vendedor, 'es') || a.descripcion.localeCompare(b.descripcion, 'es'),
    );
    return { filas: filas.slice(0, MAXIMO_FILAS), recortado: filas.length > MAXIMO_FILAS };
  }

  /** Para la pantalla. */
  async listar(query: ProductosVendidosQuery, usuario: UsuarioSesion) {
    const conGanancia = usuario.esAdmin;
    const { filas, recortado } = await this.filas(query);
    const t = totales(filas);
    return {
      conGanancia,
      recortado,
      filas: filas.map((f) => ({
        fecha: f.fecha,
        vendedor: f.vendedor,
        descripcion: f.descripcion,
        tipo: f.tipo,
        cantidad: f.cantidad,
        precioVenta: aMonto(f.bruto),
        descuento: aMonto(f.descuento),
        ventaNeta: aMonto(f.neto),
        ...(conGanancia ? { costo: f.tipo === 'producto' ? aMonto(f.costo) : null, ganancia: f.tipo === 'producto' ? aMonto(f.neto - f.costo) : null } : {}),
      })),
      totales: {
        cantidad: t.cantidad,
        precioVenta: aMonto(t.bruto),
        descuento: aMonto(t.descuento),
        ventaNeta: aMonto(t.neto),
        ...(conGanancia ? { costo: aMonto(t.costo), ganancia: aMonto(t.ganancia) } : {}),
      },
    };
  }

  /** Para PDF y Excel (mismo formato que el resto de los reportes y listados). */
  async exportar(query: ProductosVendidosQuery, usuario: UsuarioSesion): Promise<Exportable> {
    const conGanancia = usuario.esAdmin;
    const [{ filas, recortado }, vendedores] = await Promise.all([
      this.filas(query),
      query.usuarioIds.length ? this.prisma.usuario.findMany({ where: { id: { in: query.usuarioIds } }, select: { nombre: true }, orderBy: { nombre: 'asc' } }) : [],
    ]);
    const t = totales(filas);
    const bs = (c: number) => c / 100;
    const filtros: FiltroAplicado[] = [{ etiqueta: 'Período', valor: `${fechaTexto(query.desde)} al ${fechaTexto(query.hasta)}` }];
    filtro(filtros, 'Tipo', NOMBRE_TIPO[query.tipo]);
    filtro(filtros, vendedores.length > 1 ? 'Vendedores' : 'Vendedor', vendedores.map((v) => v.nombre).join(', '));
    filtro(filtros, 'Producto', query.q ? `"${query.q}"` : null);
    const columnas: ColumnaExport[] = [
      { titulo: '#', ancho: 5, tipo: 'entero' },
      { titulo: 'Fecha', ancho: 11, tipo: 'fecha' },
      { titulo: 'Vendedor', ancho: 18 },
      { titulo: 'Producto / servicio', ancho: 32 },
      { titulo: 'Tipo', ancho: 10 },
      { titulo: 'Cant.', ancho: 7, tipo: 'entero' },
      { titulo: 'P. venta', ancho: 11, tipo: 'dinero' },
      ...(conGanancia ? [{ titulo: 'Costo', ancho: 11, tipo: 'dinero' } as ColumnaExport] : []),
      { titulo: 'Descuento', ancho: 11, tipo: 'dinero' },
      { titulo: 'Venta neta', ancho: 12, tipo: 'dinero' },
      ...(conGanancia ? [{ titulo: 'Ganancia', ancho: 11, tipo: 'dinero' } as ColumnaExport] : []),
    ];
    return {
      titulo: 'Reporte de productos vendidos',
      archivo: 'productos-vendidos',
      horizontal: true,
      filtros,
      resumen: [
        { etiqueta: 'Vendiste', valor: `Bs ${aMonto(t.neto)}` },
        ...(conGanancia
          ? [
              { etiqueta: 'Te costó', valor: `Bs ${aMonto(t.costo)}` },
              { etiqueta: 'Te quedó (ganancia, solo productos)', valor: `Bs ${aMonto(t.ganancia)}` },
            ]
          : [{ etiqueta: 'Unidades', valor: String(t.cantidad) }]),
      ],
      columnas,
      filas: filas.map((f, i): Celda[] => [
        i + 1,
        fechaLocal(f.fecha),
        f.vendedor,
        f.descripcion,
        f.tipo === 'producto' ? 'Producto' : 'Servicio',
        f.cantidad,
        bs(f.bruto),
        ...(conGanancia ? [f.tipo === 'producto' ? bs(f.costo) : null] : []),
        bs(f.descuento),
        bs(f.neto),
        ...(conGanancia ? [f.tipo === 'producto' ? bs(f.neto - f.costo) : null] : []),
      ]),
      pie: [null, null, null, null, 'Total', t.cantidad, bs(t.bruto), ...(conGanancia ? [bs(t.costo)] : []), bs(t.descuento), bs(t.neto), ...(conGanancia ? [bs(t.ganancia)] : [])],
      recortado,
    };
  }
}

function totales(filas: FilaVendida[]) {
  const t = { cantidad: 0, bruto: 0, descuento: 0, neto: 0, costo: 0, ganancia: 0 };
  for (const f of filas) {
    t.cantidad += f.cantidad;
    t.bruto += f.bruto;
    t.descuento += f.descuento;
    t.neto += f.neto;
    t.costo += f.costo;
    if (f.tipo === 'producto') t.ganancia += f.neto - f.costo;
  }
  return t;
}

function inicioDelDia(fecha: string, sumarDias = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + sumarDias);
}

/** "aaaa-mm-dd" -> fecha local (para la columna de tipo fecha). */
function fechaLocal(iso: string): Date {
  return inicioDelDia(iso);
}
