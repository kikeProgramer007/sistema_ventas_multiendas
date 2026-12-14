import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { ReportesService } from './reportes.service.js';
import { ConfiguracionService } from '../../sistema/configuracion/configuracion.service.js';
import { agregarHojaReporte, type MembreteReporte } from '../../shared/utilidades/excel/hoja-reporte.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import type { RotacionQuery } from './reportes.schemas.js';

/**
 * Reportes en Excel (.xlsx) con el formato estándar del sistema (ver common/excel/hoja-reporte.ts):
 * se abren en Excel o LibreOffice, se pueden filtrar y ordenar, y se imprimen en carta.
 */
@Injectable()
export class ReportesExcelService {
  constructor(
    private readonly reportes: ReportesService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  /** Lotes vencidos (rojo) y por vencer (naranja) + agotados y stock bajo, en dos hojas. */
  async vencimientos(usuario: UsuarioSesion): Promise<Buffer> {
    const [venc, faltantes, membrete] = await Promise.all([this.reportes.vencimientos(), this.reportes.faltantes(), this.membrete(usuario)]);
    const libro = nuevoLibro(membrete);

    agregarHojaReporte(libro, 'Vencimientos', {
      titulo: 'Vencidos y por vencer',
      filtros: [
        { etiqueta: 'Por vencer', valor: `Próximos ${venc.diasPorVencer} días` },
        { etiqueta: 'Al', valor: membrete.ahora.toLocaleDateString('es-BO') },
      ],
      columnas: [
        { titulo: 'Código', ancho: 14 },
        { titulo: 'Producto', ancho: 38 },
        { titulo: 'Laboratorio', ancho: 16 },
        { titulo: 'Lote', ancho: 11 },
        { titulo: 'Vence', ancho: 11, tipo: 'fecha' },
        { titulo: 'Días', ancho: 7, tipo: 'entero' },
        { titulo: 'Saldo', ancho: 8, tipo: 'entero' },
        { titulo: 'Estado', ancho: 12, alinear: 'center' },
      ],
      filas: venc.lotes.map((l) => [
        l.codigo, l.descripcion, l.laboratorio, l.numero || '—', new Date(`${l.vencimiento}T12:00:00`), l.diasRestantes, l.existencia,
        l.estado === 'vencido' ? 'VENCIDO' : 'Por vencer',
      ]),
      resaltar: (f) => (f[7] === 'VENCIDO' ? 'rojo' : 'naranja'),
    }, membrete);

    agregarHojaReporte(libro, 'Agotados y stock bajo', {
      titulo: 'Agotados y con stock bajo',
      filtros: [{ etiqueta: 'Al', valor: membrete.ahora.toLocaleDateString('es-BO') }],
      columnas: [
        { titulo: 'Código', ancho: 14 },
        { titulo: 'Producto', ancho: 40 },
        { titulo: 'Laboratorio', ancho: 18 },
        { titulo: 'Stock', ancho: 8, tipo: 'entero' },
        { titulo: 'Mínimo', ancho: 8, tipo: 'entero' },
        { titulo: 'Estado', ancho: 12, alinear: 'center' },
      ],
      filas: faltantes.map((f) => [f.codigo, f.descripcion, f.laboratorio, f.existencia, f.stockMinimo, f.estado === 'agotado' ? 'AGOTADO' : 'Stock bajo']),
      resaltar: (f) => (f[5] === 'AGOTADO' ? 'rojo' : undefined),
    }, membrete);

    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  /** Productos de mayor rotación con días de stock y compra sugerida. */
  async rotacion(query: RotacionQuery, usuario: UsuarioSesion): Promise<Buffer> {
    const [datos, membrete] = await Promise.all([this.reportes.rotacion(query), this.membrete(usuario)]);
    const libro = nuevoLibro(membrete);
    agregarHojaReporte(libro, 'Rotación', {
      titulo: 'Productos de mayor rotación',
      filtros: [
        { etiqueta: 'Desde', valor: fecha(query.desde) },
        { etiqueta: 'Hasta', valor: fecha(query.hasta) },
        { etiqueta: 'Compra para', valor: `${datos.objetivo} días` },
      ],
      columnas: [
        { titulo: 'N.º', ancho: 5, tipo: 'entero', alinear: 'center' },
        { titulo: 'Código', ancho: 14 },
        { titulo: 'Producto', ancho: 36 },
        { titulo: 'Laboratorio', ancho: 15 },
        { titulo: 'Vendidas', ancho: 9, tipo: 'entero' },
        { titulo: 'Por día', ancho: 8, tipo: 'dinero' },
        { titulo: 'Stock', ancho: 8, tipo: 'entero' },
        { titulo: 'Días de stock', ancho: 9, alinear: 'center' },
        { titulo: 'Comprar', ancho: 9, tipo: 'entero' },
        { titulo: 'Vendido (Bs)', ancho: 12, tipo: 'dinero' },
      ],
      filas: datos.productos.map((p, i) => [i + 1, p.codigo, p.descripcion, p.laboratorio, p.unidades, p.porDia, p.stock, p.diasStock ?? '—', p.sugerido, Number(p.total)]),
      resaltar: (f) => (typeof f[7] === 'number' && f[7] < 7 ? 'rojo' : undefined),
    }, membrete);
    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  private async membrete(usuario: UsuarioSesion): Promise<MembreteReporte> {
    const [farmacia, logo] = await Promise.all([this.configuracion.obtener(), this.configuracion.logo()]);
    return { farmacia, logo: logo?.datos ?? null, logoTipo: logo?.tipo ?? null, usuario: usuario.nombre, ahora: new Date() };
  }
}

function nuevoLibro(m: MembreteReporte) {
  const libro = new ExcelJS.Workbook();
  libro.creator = m.farmacia.nombre;
  libro.created = m.ahora;
  return libro;
}

function fecha(iso: string) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
