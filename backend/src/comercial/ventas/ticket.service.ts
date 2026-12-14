import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { VentasService, type VentaCompleta } from './ventas.service.js';
import { ConfiguracionService } from '../../sistema/configuracion/configuracion.service.js';
import { aMonto } from '../../shared/utilidades/dinero.js';

// Ticket térmico de 80 mm (ancho útil ~72 mm) generado con PDFKit. No lleva el logo de la empresa
// (decisión de la farmacia: solo nombre, dirección y teléfono); los reportes en carta sí lo llevan.
const MM = 72 / 25.4;
const ANCHO = 80 * MM;
const MARGEN = 4 * MM;
const UTIL = ANCHO - MARGEN * 2;

@Injectable()
export class TicketService {
  constructor(
    private readonly ventas: VentasService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  async generar(id: number): Promise<Buffer> {
    const [venta, farmacia] = await Promise.all([this.ventas.obtenerCompleta(id), this.configuracion.obtener()]);
    // Alto calculado según el contenido: un ticket es un rollo continuo, sin espacio sobrante.
    const alto = calcularAlto(venta, farmacia);
    const doc = new PDFDocument({ size: [ANCHO, alto], margin: MARGEN, info: { Title: `Ticket ${numero(venta.id)}` } });
    const partes: Buffer[] = [];
    doc.on('data', (p: Buffer) => partes.push(p));
    const fin = new Promise<Buffer>((ok) => doc.on('end', () => ok(Buffer.concat(partes))));

    this.encabezado(doc, farmacia, venta);
    this.detalle(doc, venta);
    this.totales(doc, venta);
    if (venta.anulada) this.selloAnulada(doc, venta);
    else if (farmacia.pieTicket) doc.moveDown(0.8).font('Helvetica').fontSize(7.5).text(farmacia.pieTicket, MARGEN, doc.y, { align: 'center', width: UTIL });
    doc.end();
    return fin;
  }

  private encabezado(doc: PDFKit.PDFDocument, f: { nombre: string; direccion: string; telefono: string }, v: VentaCompleta) {
    doc.font('Helvetica-Bold').fontSize(11).text(f.nombre, { align: 'center', width: UTIL });
    doc.font('Helvetica').fontSize(7.5);
    if (f.direccion) doc.text(f.direccion, { align: 'center', width: UTIL });
    if (f.telefono) doc.text(`Tel.: ${f.telefono}`, { align: 'center', width: UTIL });
    this.linea(doc);
    doc.font('Helvetica-Bold').fontSize(9).text(`TICKET N° ${numero(v.id)}`, { align: 'center', width: UTIL });
    doc.font('Helvetica').fontSize(7.5);
    doc.text(`Fecha: ${v.fecha.toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' })}`);
    doc.text(`Cliente: ${v.cliente.nombre}`);
    doc.text(`Atendió: ${v.usuario.nombre}`);
    this.linea(doc);
  }

  private detalle(doc: PDFKit.PDFDocument, v: VentaCompleta) {
    const colCant = 22, colTotal = 46;
    const y0 = doc.y;
    doc.font('Helvetica-Bold').fontSize(7.5);
    doc.text('Cant', MARGEN, y0, { width: colCant });
    doc.text('Descripción', MARGEN + colCant, y0, { width: UTIL - colCant - colTotal });
    doc.text('Importe', MARGEN + UTIL - colTotal, y0, { width: colTotal, align: 'right' });
    doc.font('Helvetica').moveDown(0.3);
    for (const d of v.detalles) {
      const y = doc.y;
      const descripcion = d.descripcion;
      doc.text(String(d.cantidad), MARGEN, y, { width: colCant });
      doc.text(descripcion, MARGEN + colCant, y, { width: UTIL - colCant - colTotal });
      const yFin = doc.y;
      doc.text(aMonto(d.totalCentavos), MARGEN + UTIL - colTotal, y, { width: colTotal, align: 'right' });
      doc.y = yFin;
      const extra = `${d.cantidad} x ${aMonto(d.precioCentavos)}${d.descuentoCentavos ? `  desc. -${aMonto(d.descuentoCentavos)}` : ''}`;
      doc.fillColor('#555').fontSize(6.5).text(extra, MARGEN + colCant, doc.y, { width: UTIL - colCant }).fillColor('#000').fontSize(7.5);
      doc.moveDown(0.2);
    }
    this.linea(doc);
  }

  private totales(doc: PDFKit.PDFDocument, v: VentaCompleta) {
    const fila = (etiqueta: string, valor: string, negrita = false) => {
      const y = doc.y;
      doc.font(negrita ? 'Helvetica-Bold' : 'Helvetica').fontSize(negrita ? 10 : 8);
      doc.text(etiqueta, MARGEN, y, { width: UTIL / 2 });
      doc.text(valor, MARGEN + UTIL / 2, y, { width: UTIL / 2, align: 'right' });
    };
    fila('TOTAL Bs', aMonto(v.totalCentavos), true);
    if (v.pagoQrCentavos > 0) fila('Pago QR', aMonto(v.pagoQrCentavos));
    if (v.pagoQrCentavos > 0 && v.pagoEfectivoCentavos > 0) fila('Pago efectivo', aMonto(v.pagoEfectivoCentavos));
    if (v.importeRecibidoCentavos !== null) {
      fila('Efectivo recibido', aMonto(v.importeRecibidoCentavos));
      fila('Cambio', aMonto(v.cambioCentavos ?? 0));
    }
  }

  private selloAnulada(doc: PDFKit.PDFDocument, v: VentaCompleta) {
    this.linea(doc);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#c00').text('*** VENTA ANULADA ***', MARGEN, doc.y, { align: 'center', width: UTIL });
    doc.font('Helvetica').fontSize(7).fillColor('#000');
    if (v.anuladaEn) doc.text(`El ${v.anuladaEn.toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' })} por ${v.anuladaPor?.nombre ?? '-'}`, { align: 'center', width: UTIL });
    if (v.motivoAnulacion) doc.text(`Motivo: ${v.motivoAnulacion}`, { align: 'center', width: UTIL });
  }

  private linea(doc: PDFKit.PDFDocument) {
    doc.moveDown(0.3);
    doc.moveTo(MARGEN, doc.y).lineTo(ANCHO - MARGEN, doc.y).dash(1.5, { space: 1.5 }).strokeColor('#888').stroke().undash();
    doc.moveDown(0.4);
  }
}

// Estimación del alto en milímetros (cabecera + líneas + totales + pie).
function calcularAlto(v: VentaCompleta, f: { direccion: string; telefono: string; pieTicket: string }) {
  const cabecera = 40 + (f.direccion ? 3.5 : 0) + (f.telefono ? 3.5 : 0);
  const lineas = v.detalles.reduce((mm, d) => {
    const texto = d.descripcion;
    return mm + 7 + Math.floor(texto.length / 32) * 3.5; // nombres largos ocupan más de una línea
  }, 0);
  const totales = 8 + (v.importeRecibidoCentavos !== null ? 8 : 0) + (v.pagoQrCentavos > 0 ? 4 : 0) + (v.pagoQrCentavos > 0 && v.pagoEfectivoCentavos > 0 ? 4 : 0);
  const anulada = v.anulada ? 6 + Math.floor((v.motivoAnulacion ?? '').length / 40) * 3 : 0;
  // Pie: cada línea escrita ocupa una o más líneas impresas (~45 letras por línea).
  const pie = v.anulada || !f.pieTicket ? 0 : 3 + f.pieTicket.split('\n').reduce((mm, l) => mm + Math.max(1, Math.ceil(l.length / 45)) * 3.3, 0);
  return (cabecera + lineas + totales + anulada + pie + 6) * MM;
}

function numero(id: number) {
  return String(id).padStart(6, '0');
}
