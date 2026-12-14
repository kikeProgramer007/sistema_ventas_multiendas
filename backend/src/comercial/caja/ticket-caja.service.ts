import { aMonto } from '../../shared/utilidades/dinero.js';
import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { TurnosService } from './turnos.service.js';
import { ConfiguracionService } from '../../sistema/configuracion/configuracion.service.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';

// Ticket térmico de 80 mm (ancho útil ~72 mm) con el arqueo de un turno de caja.
const MM = 72 / 25.4;
const ANCHO = 80 * MM;
const MARGEN = 4 * MM;
const UTIL = ANCHO - MARGEN * 2;
type Movimientos = Awaited<ReturnType<TurnosService['movimientos']>>;

/**
 * Ticket de caja: se puede imprimir en cualquier momento (caja abierta = estado actual)
 * y es el comprobante que se muestra al cerrar.
 */
@Injectable()
export class TicketCajaService {
  constructor(
    private readonly turnos: TurnosService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  async generar(id: number, usuario: UsuarioSesion): Promise<Buffer> {
    const [m, farmacia] = await Promise.all([this.turnos.movimientos(id, usuario), this.configuracion.obtener()]);
    // Se dibuja dos veces: la primera solo para medir el alto (el ticket es un rollo continuo, sin espacio sobrante).
    const alto = await this.dibujar(m, farmacia.nombre, 2000 * MM, true);
    return this.dibujar(m, farmacia.nombre, alto, false);
  }

  private dibujar(m: Movimientos, nombre: string, alto: number, medir: true): Promise<number>;
  private dibujar(m: Movimientos, nombre: string, alto: number, medir: false): Promise<Buffer>;
  private dibujar(m: Movimientos, nombre: string, alto: number, medir: boolean): Promise<number | Buffer> {
    const t = m.turno;
    const numero = String(t.id).padStart(5, '0');
    const doc = new PDFDocument({ size: [ANCHO, alto], margin: MARGEN, info: { Title: `Caja N.º ${numero}` } });
    const partes: Buffer[] = [];
    const fin = new Promise<Buffer>((resolve, reject) => {
      doc.on('data', (p: Buffer) => { if (!medir) partes.push(p); });
      doc.on('error', reject);
      doc.on('end', () => resolve(Buffer.concat(partes)));
    });
    dibujarTicketCaja(doc, m, nombre);
    const altoUsado = doc.y + MARGEN + 2 * MM;
    doc.end();
    return medir ? fin.then(() => altoUsado) : fin;
  }
}

type DatosTicket = Pick<Movimientos, 'ultimoTicket' | 'ingresos' | 'egresos' | 'saldo'> & {
  turno: Pick<Movimientos['turno'], 'id' | 'usuario' | 'abierta' | 'cerradaEn' | 'ventas' | 'fondoInicialTotal' |
    'anuladas' | 'contado' | 'esperado' | 'esperadoTotal' | 'diferencia' | 'observacion'> & {
    abiertaEn: string | null;
    cuentaQr: { esperado: string };
  };
};

export function dibujarTicketCaja(doc: PDFKit.PDFDocument, m: DatosTicket, nombre: string, resumido = false) {
  const t = m.turno;
  const numero = String(t.id).padStart(5, '0');
  const fecha = (iso: string | Date) => new Date(iso).toLocaleString('es-BO', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).replace(',', '');
  const fuente = (negrita = false, tamano = 9.5) =>
    doc.font(negrita ? 'Courier-Bold' : 'Courier').fontSize(tamano).lineGap(1);
  const centro = (texto: string, tamano: number, negrita = true) =>
    fuente(negrita, tamano).text(texto, MARGEN, doc.y, { width: UTIL, align: 'center' });
  const linea = (desde = MARGEN, hasta = ANCHO - MARGEN, discontinua = true) => {
    doc.save().lineWidth(discontinua ? 0.55 : 0.8);
    if (discontinua) doc.dash(3, { space: 2 });
    doc.moveTo(desde, doc.y).lineTo(hasta, doc.y).stroke().restore();
  };
  const titulo = (texto: string) => {
    doc.y += 4;
    linea();
    doc.y += 3;
    centro(texto, 10.5);
    linea();
    doc.y += 4;
  };
  const fila = (texto: string, valor: string, tipo: 'dato' | 'detalle' | 'total' | 'normal' = 'normal') => {
    const y = doc.y;
    const sangria = tipo === 'detalle' ? 11 : 0;
    const dato = tipo === 'dato';
    const total = tipo === 'total';
    // Cada dato usa el espacio restante. Los importes conservan su ancho incluso con cifras largas.
    const ancho = dato ? UTIL - fuente(true).widthOfString(texto) - 6 : fuente(total).widthOfString(valor) + 1;
    fuente(dato || total).text(texto, MARGEN + sangria, y, { width: UTIL - sangria - ancho - 4 });
    const finTexto = doc.y;
    fuente(total).text(valor, ANCHO - MARGEN - ancho, y, { width: ancho, align: 'right' });
    doc.y = Math.max(finTexto, doc.y);
  };
  const movimiento = (texto: string, valores: { total: string; efectivo: string; qr: string }, desglose = true) => {
    fila(texto, valores.total);
    if (desglose) {
      fila('Efectivo', valores.efectivo, 'detalle');
      fila('QR', valores.qr, 'detalle');
    }
  };
  const subtotal = (texto: string, valor: string) => {
    doc.y += 2;
    linea(ANCHO - MARGEN - Math.max(16 * MM, fuente(true).widthOfString(valor)), ANCHO - MARGEN, false);
    doc.y += 3;
    fila(texto, valor, 'total');
    doc.y += 2;
    linea();
    doc.y += 4;
  };

  centro(nombre.toUpperCase(), 10.5);
  centro(t.id ? 'CIERRE DE CAJA' : 'RESUMEN DEL DÍA', 14);
  if (t.id) {
    centro(`Caja N.º ${numero}`, 10, false);
    titulo('INFORMACIÓN');
    fila('Responsable', t.usuario.nombre.toUpperCase(), 'dato');
    fila('Estado', t.abierta ? 'ABIERTA' : 'CERRADA', 'dato');
    fila('Apertura', t.abiertaEn ? fecha(t.abiertaEn) : '—', 'dato');
    fila('Cierre', t.cerradaEn ? fecha(t.cerradaEn) : '—', 'dato');
    fila('Último ticket', m.ultimoTicket ? String(m.ultimoTicket).padStart(6, '0') : '—', 'dato');
  }
  fila('Cantidad de ventas', String(t.ventas), 'dato');

  titulo('MOVIMIENTOS EN Bs');
  const { ingresos: i, egresos: e, saldo } = m;
  fuente(true).text('INGRESOS', MARGEN, doc.y, { width: UTIL });
  movimiento('Fondo inicial', { total: t.fondoInicialTotal, efectivo: i.fondo, qr: i.fondoQr });
  movimiento('Ventas', i.ventas);
  movimiento('Otros ingresos', i.otros, Number(i.otros.total) > 0);
  if (!resumido) fila('Descuentos de referencia', i.descuentos);
  subtotal('TOTAL INGRESOS', i.total);
  fuente(true).text('EGRESOS', MARGEN, doc.y, { width: UTIL });
  movimiento('Gastos', e.gastos);
  movimiento('Compras', e.compras, e.compras.cantidad > 0);
  subtotal('TOTAL EGRESOS', e.total);
  fila('SALDO NETO', saldo.total, 'total');
  fila('Efectivo', saldo.efectivo, 'detalle');
  fila('QR', saldo.cuentas, 'detalle');
  if (!resumido && t.anuladas.cantidad) fila(`Anuladas sin sumar: ${t.anuladas.cantidad}`, t.anuladas.total);

  if (!t.id && t.contado === null) return;
  titulo('CUADRE DE CAJA');
  const qr = t.cuentaQr.esperado;
  const contado = t.contado === null ? '—' : aMonto(Math.round(Number(t.contado) * 100) + Math.round(Number(qr) * 100));
  const columna = UTIL / 3;
  const cuadre = (concepto: string, esperado: string, real: string, negrita = false) => {
    const y = doc.y;
    const valores = [concepto, esperado, real];
    const tamano = Math.min(9.5, (columna - 4) / (0.6 * Math.max(...valores.map((v) => v.length))));
    fuente(negrita, tamano);
    valores.forEach((texto, indice) => {
      doc.text(texto, MARGEN + indice * columna, y, { width: columna, align: indice ? 'right' : 'left' });
    });
  };
  cuadre('', 'ESPERADO', 'CONTADO', true);
  cuadre('Efectivo', t.esperado, t.contado ?? '—');
  cuadre('QR', qr, qr);
  doc.y += 2;
  for (const i of [1, 2]) linea(MARGEN + columna * i + 9, MARGEN + columna * (i + 1));
  doc.y += 3;
  cuadre('TOTAL', t.esperadoTotal, contado, true);
  doc.y += 2;
  linea();
  doc.y += 3;
  fila('DIFERENCIA', t.diferencia ?? '—', 'total');
  if (t.observacion) fuente().text(`Observación: ${t.observacion}`, MARGEN, doc.y, { width: UTIL });
  if (t.diferencia !== null) {
    const dif = Number(t.diferencia);
    doc.y += 4;
    centro(dif === 0 ? 'LA CAJA CUADRA' : dif > 0 ? 'SOBRANTE' : 'FALTANTE', 10);
  }
  if (resumido) return;
  doc.y += 12 * MM;
  linea(MARGEN + UTIL / 8, ANCHO - MARGEN - UTIL / 8, false);
  doc.y += 4;
  centro('Firma del cajero', 9, false);
}
