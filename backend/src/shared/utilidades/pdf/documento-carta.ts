import PDFDocument from 'pdfkit';

/**
 * Documento PDF tamaño carta: el formato único de los reportes impresos del sistema
 * (listados exportados, reportes, arqueo y cierre de caja).
 *
 * Letra Courier; encabezado en tres columnas alineadas arriba (se repite en cada página):
 *   izquierda → logo pequeño y datos de la farmacia
 *   centro    → título del reporte y subtítulo (filtros o período)
 *   derecha   → quién lo generó y cuándo
 * Tablas compactas con borde en cada celda (la cabecera se repite al pasar de página),
 * totales debajo a la izquierda y "Página X" al pie.
 *
 *   const pdf = new DocumentoCarta({ farmacia, titulo: 'Laboratorios', subtitulo: 'Sin filtros', generadoPor: 'Ana', logo });
 *   pdf.resumen([{ etiqueta: 'Total vendido', valor: 'Bs 120.00' }]);
 *   pdf.seccion('Ventas por día');
 *   pdf.tabla(columnas, filas, pie);
 *   pdf.totales([{ etiqueta: 'Registros', valor: '10' }]);
 *   const buffer = await pdf.terminar();
 */
const MM = 72 / 25.4;
const MARGEN_X = 12 * MM;
const MARGEN_ARRIBA = 10 * MM;
const MARGEN_ABAJO = 16 * MM;
const CARTA = { ancho: 612, alto: 792 };
/** Logo pequeño: tamaño máximo (si los datos de la farmacia ocupan menos alto, se achica a su altura). */
const LOGO = { ancho: 40, alto: 36 };
/** Datos de la farmacia (arriba a la izquierda): letra pequeña para que el encabezado no crezca. */
const TAM_NOMBRE = 8.5;
const TAM_DATOS = 6.5;
/** Columna central (título) como fracción del ancho útil; las otras dos se reparten el resto. */
const ANCHO_CENTRO = 0.3;
const SEPARACION = 8;

const FUENTE = 'Courier';
const NEGRITA = 'Courier-Bold';
/** Celdas compactas: texto de 8 pt con el mismo relleno (3 pt) arriba, abajo y a los lados. */
const TAM_CELDA = 8;
const RELLENO = 3;
/** Espacio entre renglones cuando el texto de una celda ocupa más de una línea. */
const ENTRE_RENGLONES = 1.5;
/**
 * La línea de Courier reserva bajo el texto más aire que sobre las mayúsculas (para g, p, y…):
 * se descuenta ese sobrante del alto de la fila para que el espacio se vea igual arriba y abajo (medido: ~3 pt).
 */
const SOBRANTE_INFERIOR = 2.5;
/** Y se baja el texto apenas para centrarlo entre los bordes de la celda. */
const AJUSTE_VERTICAL = 0.35;

export interface DatosFarmacia {
  nombre: string;
  direccion: string;
  telefono: string;
  email: string;
}

export interface ColumnaPdf {
  titulo: string;
  /** Fracción del ancho útil (la suma de todas debería ser 1). */
  ancho: number;
  alinear?: 'left' | 'right' | 'center';
}

export interface OpcionesDocumento {
  /** Datos de la farmacia: van arriba a la izquierda, junto al logo. */
  farmacia: DatosFarmacia;
  titulo: string;
  /** Línea bajo el título (ej: "Período: …" o los filtros usados). */
  subtitulo?: string;
  /** Usuario que generó el reporte (arriba a la derecha). */
  generadoPor: string;
  /** Logo de la empresa (PNG o JPG): arriba a la izquierda. */
  logo?: Buffer | null;
  horizontal?: boolean;
  /** Fecha de generación (arriba a la derecha, "aaaa-mm-dd hh:mm:ss"). */
  generado?: Date;
}

export class DocumentoCarta {
  private readonly doc: PDFKit.PDFDocument;
  private readonly partes: Buffer[] = [];
  private readonly fin: Promise<Buffer>;
  private readonly ancho: number;
  private readonly alto: number;
  private readonly util: number;
  private readonly limite: number;
  /** Cabecera de la tabla en curso: se repite al pasar de página. */
  private cabeceraActual: (() => void) | null = null;

  constructor(private readonly opciones: OpcionesDocumento) {
    this.ancho = opciones.horizontal ? CARTA.alto : CARTA.ancho;
    this.alto = opciones.horizontal ? CARTA.ancho : CARTA.alto;
    this.util = this.ancho - MARGEN_X * 2;
    this.limite = this.alto - MARGEN_ABAJO;
    this.doc = new PDFDocument({
      size: 'LETTER',
      layout: opciones.horizontal ? 'landscape' : 'portrait',
      margins: { top: MARGEN_ARRIBA, bottom: 0, left: MARGEN_X, right: MARGEN_X },
      bufferPages: true,
      info: { Title: opciones.titulo, Author: opciones.farmacia.nombre },
    });
    this.doc.on('data', (p: Buffer) => this.partes.push(p));
    this.fin = new Promise((ok) => this.doc.on('end', () => ok(Buffer.concat(this.partes))));
    this.encabezado();
  }

  /**
   * Datos en una grilla compacta de 3 columnas (4 en hoja horizontal), llenada por filas:
   * "Etiqueta:" en negrita y el valor al lado, con las etiquetas de cada columna alineadas.
   * Sirve para los filtros de un listado y para los indicadores de un reporte.
   */
  resumen(datos: { etiqueta: string; valor: string }[]) {
    if (!datos.length) return;
    const doc = this.doc;
    const columnas = Math.min(datos.length, this.opciones.horizontal ? 4 : 3);
    const separacion = 10;
    const anchoColumna = (this.util - separacion * (columnas - 1)) / columnas;
    const tam = 7.5;
    // Ancho de las etiquetas de cada columna (la más larga + un espacio), así los valores quedan alineados.
    doc.font(NEGRITA).fontSize(tam);
    const anchoEtiqueta = Array.from({ length: columnas }, (_, c) =>
      Math.min(anchoColumna * 0.55, Math.max(...datos.filter((_, i) => i % columnas === c).map((d) => doc.widthOfString(`${d.etiqueta}:`))) + 6),
    );
    for (let i = 0; i < datos.length; i += columnas) {
      const fila = datos.slice(i, i + columnas);
      doc.font(FUENTE).fontSize(tam);
      const alto = Math.max(9.5, ...fila.map((d, c) => doc.heightOfString(d.valor || ' ', { width: anchoColumna - anchoEtiqueta[c] }) + 1.5));
      this.asegurarEspacio(alto);
      const y = doc.y;
      fila.forEach((d, c) => {
        const x = MARGEN_X + c * (anchoColumna + separacion);
        doc.font(NEGRITA).fontSize(tam).fillColor('#000').text(`${d.etiqueta}:`, x, y, { width: anchoEtiqueta[c], lineBreak: false, ellipsis: true });
        doc.font(FUENTE).fontSize(tam).text(d.valor, x + anchoEtiqueta[c], y, { width: anchoColumna - anchoEtiqueta[c] });
      });
      doc.x = MARGEN_X;
      doc.y = y + alto;
    }
    doc.y += 2.5 * MM;
  }

  /** Totales debajo de la tabla, alineados a su borde izquierdo: "Etiqueta: valor" (etiqueta en negrita). */
  totales(datos: { etiqueta: string; valor: string }[]) {
    if (!datos.length) return;
    let y = this.doc.y - 3 * MM + 4; // pegado a la tabla (tabla() deja 3 mm al final)
    for (const d of datos) {
      if (y + 12 > this.limite) {
        this.nuevaPagina();
        y = this.doc.y;
      }
      const etiqueta = `${d.etiqueta}: `;
      const anchoEtiqueta = this.doc.font(NEGRITA).fontSize(8).widthOfString(etiqueta);
      this.doc.fillColor('#000').text(etiqueta, MARGEN_X + RELLENO, y, { lineBreak: false });
      this.doc.font(FUENTE).text(d.valor, MARGEN_X + RELLENO + anchoEtiqueta, y, { lineBreak: false });
      y += 12;
    }
    this.doc.x = MARGEN_X;
    this.doc.y = y + 2 * MM;
  }

  /** Párrafo de aclaración (ej: qué incluye el reporte). */
  nota(texto: string) {
    this.doc.font(FUENTE).fontSize(8).fillColor('#000');
    this.asegurarEspacio(this.doc.heightOfString(texto, { width: this.util }));
    this.doc.text(texto, MARGEN_X, this.doc.y, { width: this.util, lineGap: 2 });
    this.doc.y += 3 * MM;
  }

  private lateral?: { ancho: number; fin: number };

  /** Reserva el lado izquierdo hasta el final del ticket. Las filas siguientes recuperan el ancho completo. */
  ticketLateral(dibujar: (doc: PDFKit.PDFDocument) => void) {
    const doc = this.doc;
    const inicio = doc.y;
    doc.save().translate(MARGEN_X - 4 * MM, inicio);
    doc.y = 0;
    dibujar(doc);
    const fin = inicio + doc.y + 8;
    doc.restore().lineGap(0);
    doc.x = MARGEN_X;
    doc.y = inicio;
    this.lateral = { ancho: 80 * MM, fin };
    doc.save().lineWidth(0.5).dash(2).moveTo(MARGEN_X + 76 * MM, inicio)
      .lineTo(MARGEN_X + 76 * MM, fin - 8).stroke().restore();
  }

  private get sangria() {
    return this.lateral && this.doc.y < this.lateral.fin ? this.lateral.ancho : 0;
  }

  terminarLateral() {
    if (this.lateral) this.doc.y = Math.max(this.doc.y, this.lateral.fin);
    this.lateral = undefined;
  }

  seccion(titulo: string, nota?: string) {
    this.asegurarEspacio(48);
    this.doc.y += 1.5 * MM;
    const x = MARGEN_X + this.sangria;
    const width = this.util - this.sangria;
    this.doc.font(NEGRITA).fontSize(9).fillColor('#000').text(titulo, x, this.doc.y, { width });
    if (nota) this.doc.font(FUENTE).fontSize(7).fillColor('#444').text(nota, x, this.doc.y + 1, { width });
    this.doc.fillColor('#000');
    this.doc.y += 1.5 * MM;
  }

  /** Párrafo de texto simple (ej: "No hubo ventas en el período" u observaciones). */
  parrafo(texto: string) {
    this.nota(texto);
  }

  /** Líneas para firmar, una al lado de otra (ej: "Entregué conforme", "Recibí conforme"). */
  firmas(etiquetas: string[]) {
    this.asegurarEspacio(62);
    const y = this.doc.y + 36;
    const ancho = this.util / etiquetas.length;
    etiquetas.forEach((etiqueta, i) => {
      const x = MARGEN_X + i * ancho + 20;
      this.doc.moveTo(x, y).lineTo(x + ancho - 40, y).lineWidth(0.6).strokeColor('#000').stroke();
      this.doc.font(FUENTE).fontSize(8).fillColor('#000').text(etiqueta, x, y + 4, { width: ancho - 40, align: 'center' });
    });
    this.doc.x = MARGEN_X;
    this.doc.y = y + 20;
  }

  /**
   * Tabla con borde en cada celda; si no entra, continúa en otra página repitiendo la cabecera.
   * `pie`: fila de totales en negrita. `colorFila`: color del texto de una fila (ej: vencidos en rojo).
   */
  tabla(columnas: ColumnaPdf[], filas: string[][], pie?: string[], colorFila?: (fila: string[]) => string | undefined) {
    let margen = this.sangria;
    let anchos: number[];
    let xs: number[];
    const ajustar = () => {
      margen = this.sangria;
      anchos = columnas.map((c) => c.ancho * (this.util - margen));
      xs = anchos.map((_, i) => MARGEN_X + margen + anchos.slice(0, i).reduce((s, a) => s + a, 0));
    };
    ajustar();
    const opcionesTexto = (i: number) => ({ width: anchos[i] - RELLENO * 2, lineGap: ENTRE_RENGLONES });

    // Alto de la fila: el texto más alto de sus celdas + el mismo relleno arriba y abajo.
    const alto = (celdas: string[], fuente: string) => {
      this.doc.font(fuente).fontSize(TAM_CELDA);
      const texto = Math.max(...celdas.map((t, i) => this.doc.heightOfString(t || ' ', opcionesTexto(i))));
      return texto - ENTRE_RENGLONES - SOBRANTE_INFERIOR + RELLENO * 2;
    };

    const fila = (celdas: string[], fuente: string, color = '#000') => {
      const h = alto(celdas, fuente);
      const y = this.doc.y;
      this.doc.lineWidth(0.45).strokeColor('#000');
      celdas.forEach((texto, i) => {
        this.doc.rect(xs[i], y, anchos[i], h).stroke();
        this.doc.font(fuente).fontSize(TAM_CELDA).fillColor(color).text(texto, xs[i] + RELLENO, y + RELLENO + AJUSTE_VERTICAL, {
          ...opcionesTexto(i),
          align: columnas[i].alinear ?? 'left',
        });
      });
      this.doc.fillColor('#000');
      this.doc.x = MARGEN_X;
      this.doc.y = y + h;
    };

    if (filas.length === 0) {
      this.asegurarEspacio(7 * MM);
      const y = this.doc.y;
      this.doc.lineWidth(0.45).strokeColor('#000').rect(MARGEN_X, y, this.util, 7 * MM).stroke();
      this.doc.font(FUENTE).fontSize(9).fillColor('#000').text('No hay registros para los filtros seleccionados.', MARGEN_X, y + 2 * MM, { width: this.util, align: 'center' });
      this.doc.y = y + 7 * MM + 3 * MM;
      return;
    }

    const titulos = columnas.map((c) => c.titulo);
    this.cabeceraActual = () => { ajustar(); fila(titulos, NEGRITA); };
    if (this.doc.y + alto(titulos, NEGRITA) + alto(filas[0], FUENTE) > this.limite) this.nuevaPagina();
    else this.cabeceraActual();
    for (const f of filas) {
      if (margen && !this.sangria && this.doc.y + 48 < this.limite) this.cabeceraActual();
      if (this.doc.y + alto(f, FUENTE) > this.limite) this.nuevaPagina();
      fila(f, FUENTE, colorFila?.(f));
    }
    if (pie) {
      if (this.doc.y + alto(pie, NEGRITA) > this.limite) this.nuevaPagina();
      fila(pie, NEGRITA);
    }
    this.cabeceraActual = null;
    this.doc.y += 3 * MM;
  }

  /** Cierra el documento y devuelve el PDF (escribe "Página X" en cada hoja). */
  terminar(): Promise<Buffer> {
    const { start, count } = this.doc.bufferedPageRange();
    for (let i = start; i < start + count; i++) {
      this.doc.switchToPage(i);
      this.doc.font(FUENTE).fontSize(7).fillColor('#000').text(`Página ${i - start + 1}`, MARGEN_X, this.alto - 11 * MM, {
        width: this.util,
        align: 'center',
        lineBreak: false,
      });
    }
    this.doc.end();
    return this.fin;
  }

  private nuevaPagina() {
    this.lateral = undefined;
    this.doc.addPage();
    this.encabezado();
    this.cabeceraActual?.();
  }

  /**
   * Tres columnas alineadas arriba: izquierda logo + datos de la farmacia; centro título y alcance;
   * derecha "Generado por" y "Fecha". Va en cada página.
   */
  private encabezado() {
    const { farmacia, titulo, subtitulo: alcance, logo, generadoPor } = this.opciones;
    const doc = this.doc;
    const arriba = MARGEN_ARRIBA;
    const anchoCentro = this.util * ANCHO_CENTRO;
    const anchoLado = (this.util - anchoCentro) / 2 - SEPARACION;
    const xCentro = MARGEN_X + (this.util - anchoCentro) / 2;
    const fin = MARGEN_X + this.util;
    doc.fillColor('#000');

    // Izquierda: logo pequeño y, a su lado, los datos de la farmacia.
    const lineas = [farmacia.direccion, farmacia.telefono && `Tel.: ${farmacia.telefono}`, farmacia.email].filter(Boolean) as string[];
    const datos = (x: number, ancho: number, dibujar: boolean) => {
      const y0 = arriba;
      let y = y0;
      doc.font(NEGRITA).fontSize(TAM_NOMBRE);
      if (dibujar) doc.text(farmacia.nombre, x, y, { width: ancho });
      y += doc.heightOfString(farmacia.nombre, { width: ancho });
      doc.font(FUENTE).fontSize(TAM_DATOS);
      for (const linea of lineas) {
        if (dibujar) doc.text(linea, x, y, { width: ancho, lineGap: 1 });
        y += doc.heightOfString(linea, { width: ancho, lineGap: 1 });
      }
      return y - y0;
    };
    let xDatos = MARGEN_X;
    let bajoLogo = arriba;
    if (logo) {
      try {
        const imagen = (doc as unknown as { openImage(b: Buffer): { width: number; height: number } }).openImage(logo);
        // Nunca más alto que el bloque de texto (medido con el ancho que tendría junto a un logo del ancho máximo).
        const altoTexto = datos(MARGEN_X + LOGO.ancho + 6, anchoLado - LOGO.ancho - 6, false) - 1;
        const escala = Math.min(LOGO.ancho / imagen.width, Math.min(LOGO.alto, altoTexto) / imagen.height);
        const w = imagen.width * escala;
        const h = imagen.height * escala;
        doc.image(logo, MARGEN_X, arriba + 1, { width: w, height: h });
        xDatos = MARGEN_X + w + 6;
        bajoLogo = arriba + 1 + h;
      } catch {
        // imagen dañada: el documento sale sin logo
      }
    }
    doc.y = arriba + datos(xDatos, anchoLado - (xDatos - MARGEN_X), true);
    const bajoIzquierda = Math.max(doc.y, bajoLogo);

    // Centro: título y alcance.
    doc.font(NEGRITA).fontSize(12).text(titulo, xCentro, arriba, { width: anchoCentro, align: 'center' });
    if (alcance) doc.font(FUENTE).fontSize(8).text(alcance, xCentro, doc.y + 2, { width: anchoCentro, align: 'center', lineGap: 1.5 });
    const bajoCentro = doc.y;

    // Derecha: "Etiqueta: valor" pegado al margen (etiqueta en negrita); se mide cada parte.
    const xDerecha = fin - anchoLado;
    const fila = (etiqueta: string, valor: string, y: number) => {
      const anchoValor = doc.font(FUENTE).fontSize(7.5).widthOfString(valor);
      const anchoEtiqueta = doc.font(NEGRITA).fontSize(7.5).widthOfString(`${etiqueta} `);
      doc.text(`${etiqueta} `, Math.max(xDerecha, fin - anchoValor - anchoEtiqueta), y, { lineBreak: false });
      doc.font(FUENTE).text(valor, fin - anchoValor, y, { lineBreak: false });
      return y + 7.5 * 1.45;
    };
    const bajoDerecha = fila('Fecha:', fechaHora(this.opciones.generado ?? new Date()), fila('Generado por:', generadoPor, arriba + 2));

    doc.x = MARGEN_X;
    doc.y = Math.max(bajoIzquierda, bajoCentro, bajoDerecha) + 5 * MM;
  }

  private asegurarEspacio(alto: number) {
    if (this.doc.y + alto > this.limite) this.nuevaPagina();
  }
}

const dos = (n: number) => String(n).padStart(2, '0');

/** "2026-12-12 17:41:44" (hora local). */
function fechaHora(f: Date) {
  return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())} ${dos(f.getHours())}:${dos(f.getMinutes())}:${dos(f.getSeconds())}`;
}
