import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { ConfiguracionService } from '../../sistema/configuracion/configuracion.service.js';
import { DocumentoCarta, type ColumnaPdf } from '../utilidades/pdf/documento-carta.js';
import { agregarHojaReporte } from '../utilidades/excel/hoja-reporte.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { MAXIMO_FILAS, type Celda, type ColumnaExport, type Exportable, type Formato } from './exportacion.types.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Exporta lo que se ve en una pantalla (con sus filtros) a PDF o Excel.
 * Agrega en todos los documentos: logo y datos de la farmacia, título, filtros usados,
 * quién lo generó, cuándo, y la cantidad de registros.
 */
@Injectable()
export class ExportacionService {
  constructor(private readonly configuracion: ConfiguracionService) {}

  async enviar(res: Response, formato: Formato, datos: Exportable, usuario: UsuarioSesion) {
    const [farmacia, logo] = await Promise.all([this.configuracion.obtener(), this.configuracion.logo()]);
    const ahora = new Date();
    const contexto = { farmacia, logo: logo?.datos ?? null, logoTipo: logo?.tipo ?? null, usuario: usuario.nombre, ahora };
    const nombre = `${datos.archivo}_${sello(ahora)}`;
    if (formato === 'pdf') {
      const pdf = await this.pdf(datos, contexto);
      res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nombre}.pdf"`, 'Cache-Control': 'no-store' });
      res.send(pdf);
    } else {
      const xlsx = await this.excel(datos, contexto);
      res.set({ 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="${nombre}.xlsx"`, 'Cache-Control': 'no-store' });
      res.send(xlsx);
    }
  }

  /** PDF tamaño carta con el formato estándar (ver common/pdf/documento-carta.ts). */
  private pdf(d: Exportable, c: Contexto): Promise<Buffer> {
    // Los filtros van en la grilla bajo el encabezado; sin filtros, se aclara bajo el título.
    const documento = new DocumentoCarta({
      farmacia: c.farmacia,
      titulo: d.titulo,
      subtitulo: d.filtros.length ? undefined : 'Sin filtros (todos los registros)',
      generadoPor: c.usuario,
      logo: c.logo,
      horizontal: d.horizontal,
      generado: c.ahora,
    });
    documento.resumen(d.filtros);
    if (d.recortado) documento.nota(`Se muestran los primeros ${MAXIMO_FILAS} registros; usa filtros para acotar.`);
    const total = d.columnas.reduce((s, col) => s + col.ancho, 0);
    const columnas: ColumnaPdf[] = d.columnas.map((col) => ({
      titulo: col.titulo,
      ancho: col.ancho / total,
      alinear: col.alinear ?? (col.tipo === 'dinero' || col.tipo === 'entero' ? 'right' : col.tipo === 'fecha' || col.tipo === 'fechaHora' ? 'center' : 'left'),
    }));
    const filas = d.filas.map((f) => f.map((v, i) => textoCelda(v, d.columnas[i])));
    // Filas resaltadas: el texto en rojo, naranja o gris (como en el Excel).
    const marcas = new Map(d.filas.map((f, i) => [filas[i], d.resaltar?.(f)] as const));
    const COLORES = { rojo: '#a4262c', naranja: '#c0392b', gris: '#888888' } as const;
    documento.tabla(columnas, filas, d.pie && filas.length ? d.pie.map((v, i) => textoCelda(v, d.columnas[i])) : undefined, (fila) => {
      const marca = marcas.get(fila);
      return marca ? COLORES[marca] : undefined;
    });
    documento.totales([{ etiqueta: 'Registros', valor: String(d.filas.length) }, ...(d.resumen ?? [])]);
    return documento.terminar();
  }

  /** Excel con el formato estándar de reportes (ver common/excel/hoja-reporte.ts). */
  private async excel(d: Exportable, c: Contexto): Promise<Buffer> {
    const libro = new ExcelJS.Workbook();
    libro.creator = c.farmacia.nombre;
    libro.created = c.ahora;
    agregarHojaReporte(libro, nombreHoja(d.titulo), {
      titulo: d.titulo,
      filtros: d.filtros,
      columnas: d.columnas,
      filas: d.filas,
      pie: d.pie,
      resumen: d.resumen,
      resaltar: d.resaltar,
      horizontal: d.horizontal,
      nota: d.recortado ? `Se muestran los primeros ${MAXIMO_FILAS} registros; usa filtros para acotar.` : undefined,
    }, { farmacia: c.farmacia, logo: c.logo, logoTipo: c.logoTipo, usuario: c.usuario, ahora: c.ahora });
    return Buffer.from(await libro.xlsx.writeBuffer());
  }
}

interface Contexto {
  farmacia: { nombre: string; direccion: string; telefono: string; email: string };
  logo: Buffer | null;
  logoTipo: string | null;
  usuario: string;
  ahora: Date;
}



function dos(n: number) {
  return String(n).padStart(2, '0');
}

function sello(f: Date) {
  return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}_${dos(f.getHours())}${dos(f.getMinutes())}`;
}

function textoCelda(v: Celda, col?: ColumnaExport): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    const fecha = `${dos(v.getDate())}/${dos(v.getMonth() + 1)}/${v.getFullYear()}`;
    return col?.tipo === 'fechaHora' ? `${fecha} ${dos(v.getHours())}:${dos(v.getMinutes())}` : fecha;
  }
  if (typeof v === 'number' && col?.tipo === 'dinero') return v.toFixed(2);
  return String(v);
}



/** Nombre de hoja válido para Excel (máx. 31, sin : \ / ? * [ ]). */
function nombreHoja(titulo: string) {
  return titulo.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31) || 'Datos';
}

