import type ExcelJS from 'exceljs';
import type { Celda, ColumnaExport, FiltroAplicado } from '../../exportacion/exportacion.types.js';
import type { DatosFarmacia } from '../pdf/documento-carta.js';

/**
 * Hoja de Excel con el formato estándar de los reportes y listados del sistema:
 *
 *   ┌──────────────────── NOMBRE DE LA FARMACIA (barra verde) ───────────────────┐
 *   │  LOGO  │        TÍTULO DEL REPORTE        │ Generado por: …                  │
 *   │        │        Dirección                 │ Fecha: dd/mm/aaaa hh:mm          │
 *   │        │        Tel.: …  |  correo        │                                  │
 *   ├─ FILTROS DEL REPORTE ───────────────────────────────────────────────────────┤
 *   │ Desde      │ 01/12/2026            │ Hasta      │ 12/12/2026                   │
 *   ├─ DETALLE DEL REPORTE ───────────────────────────────────────────────────────┤
 *   │ cabecera verde con filtros ▾ · filas en cebra · TOTAL GENERAL                │
 *   └ Registros: N                                                                 ┘
 *
 * Se imprime en carta, vertical u horizontal (según el ancho), con todas las columnas en el ancho
 * de la hoja, la cabecera de la tabla repetida en cada página y "Página X de Y" al pie.
 */

export interface DatosHojaReporte {
  /** Título del reporte (se muestra en mayúsculas). */
  titulo: string;
  /** Filtros aplicados (van en "FILTROS DEL REPORTE", de a dos por fila). */
  filtros: FiltroAplicado[];
  columnas: ColumnaExport[];
  filas: Celda[][];
  /** Fila de totales ("TOTAL GENERAL"). */
  pie?: Celda[];
  /** Totales o datos extra que van debajo de la tabla, junto a "Registros". */
  resumen?: FiltroAplicado[];
  resaltar?: (fila: Celda[]) => 'rojo' | 'naranja' | 'gris' | undefined;
  /** true = horizontal; sin indicar, se elige según el ancho de la tabla. */
  horizontal?: boolean;
  /** Aclaración en cursiva al final (ej: "Se muestran los primeros 10.000 registros"). */
  nota?: string;
}

export interface MembreteReporte {
  farmacia: DatosFarmacia;
  logo: Buffer | null;
  logoTipo: string | null;
  usuario: string;
  ahora: Date;
}

// Colores del formato (los del ejemplo aprobado).
const C = {
  verde: 'FF075B3C', // barra del nombre, cabecera de la tabla, títulos
  texto: 'FF17251E',
  etiqueta: 'FF18382B',
  seccion: 'FFE0EFE5', // fondo de "FILTROS / DETALLE DEL REPORTE"
  bordeSeccion: 'FF00B050',
  fondoEtiqueta: 'FFEDF5EF',
  fondoLogo: 'FFF2F5F3',
  cebra: 'FFF1F6F2',
  borde: 'FFCBD9D0',
  total: 'FFD3E9D9',
  blanco: 'FFFFFFFF',
  resaltado: {
    rojo: { fondo: 'FFF8D7DA', texto: 'FFA4262C' },
    naranja: { fondo: 'FFFDEBD9', texto: 'FFC0392B' },
    gris: { fondo: 'FFEDEDED', texto: 'FF888888' },
  },
} as const;

const PX_POR_PT = 96 / 72;
const EMU_POR_PX = 9525;
/** Ancho útil de una hoja carta vertical con márgenes de 0.4" (px a 96 ppp). */
const PX_CARTA_VERTICAL = (8.5 - 0.8) * 96;

const solido = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const fino = (argb: string): Partial<ExcelJS.Border> => ({ style: 'thin', color: { argb } });
const caja = (argb: string): Partial<ExcelJS.Borders> => ({ top: fino(argb), left: fino(argb), bottom: fino(argb), right: fino(argb) });

/** Agrega al libro una hoja con el formato estándar y la devuelve. */
export function agregarHojaReporte(libro: ExcelJS.Workbook, nombreHoja: string, d: DatosHojaReporte, m: MembreteReporte): ExcelJS.Worksheet {
  const n = d.columnas.length;
  // El encabezado necesita al menos 3 columnas (logo | título | generado por): si la tabla tiene menos, se agrega una.
  const total = Math.max(n, 3);
  const anchos = [
    ...d.columnas.map((col) => Math.max(col.ancho, col.titulo.length + 5)), // +5: lugar para la flecha del filtro
    ...Array.from({ length: total - n }, () => 24),
  ];
  const px = (desde: number, hasta: number) => anchos.slice(desde - 1, hasta).reduce((s, w) => s + w * 7 + 5, 0);
  const horizontal = d.horizontal ?? px(1, total) > PX_CARTA_VERTICAL * 1.15;

  const hoja = libro.addWorksheet(nombreHoja, {
    pageSetup: {
      paperSize: 1 as ExcelJS.PaperSize, // carta (código 1 de Excel; ExcelJS no le pone nombre)
      orientation: horizontal ? 'landscape' : 'portrait',
      fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
    headerFooter: { oddFooter: '&C&8Página &P de &N' },
  });
  hoja.columns = anchos.map((width) => ({ width }));

  const fuente = (extra: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: 'Calibri', size: 10, color: { argb: C.texto }, ...extra });
  const combinar = (fila: number, desde: number, hasta: number) => {
    if (hasta > desde) hoja.mergeCells(fila, desde, fila, hasta);
    return hoja.getCell(fila, desde);
  };

  // ── Fila 1: nombre de la farmacia en la barra verde ──
  const nombre = combinar(1, 1, total);
  nombre.value = m.farmacia.nombre.toUpperCase();
  nombre.font = fuente({ bold: true, size: 14, color: { argb: C.blanco } });
  nombre.fill = solido(C.verde);
  nombre.alignment = { horizontal: 'center', vertical: 'middle' };
  hoja.getRow(1).height = 23;

  // ── Filas 2 a 4: logo | título, dirección y teléfono | generado por y fecha ──
  const altos = [22, 15, 15];
  altos.forEach((alto, i) => (hoja.getRow(i + 2).height = alto));
  const cuando = `${dos(m.ahora.getDate())}/${dos(m.ahora.getMonth() + 1)}/${m.ahora.getFullYear()} ${dos(m.ahora.getHours())}:${dos(m.ahora.getMinutes())}`;
  // Derecha: columnas desde el final hasta ~210 px ("Generado por: …" en una línea); con poco ancho, en dos renglones.
  let r = total;
  while (r > 3 && px(r, total) < 210) r--;
  const pxDerecha = px(r, total);
  const unaLinea = (`Generado por: ${m.usuario}`.length * 9 * PX_POR_PT * 0.5) + 12 <= pxDerecha;
  if (!unaLinea && pxDerecha < 150) {
    // Muy angosta (ej: una columna "Productos"): se ensancha lo justo para el nombre del usuario.
    anchos[total - 1] += Math.ceil((150 - pxDerecha) / 7);
    hoja.getColumn(total).width = anchos[total - 1];
  }
  // Izquierda: el logo en su recuadro gris (columnas hasta ~100 px). Si así el centro queda angosto
  // (tablas de pocas columnas), el logo va suelto a la izquierda y el centro usa todo el ancho sin pisarlo.
  const tamLogo = tamanoLogo(m);
  let l = 0;
  if (tamLogo) {
    l = 1;
    while (l < r - 2 && px(1, l) < 100) l++;
  }
  const suelto = l > 0 && px(l + 1, r - 1) < 260;
  if (suelto) l = 0;
  const centro = [l + 1, r - 1];

  const lineasCentro: [string, Partial<ExcelJS.Font>][] = [
    [d.titulo.toUpperCase(), fuente({ bold: true, size: 15, color: { argb: C.verde } })],
    [m.farmacia.direccion, fuente()],
    [[m.farmacia.telefono && `Tel.: ${m.farmacia.telefono}`, m.farmacia.email].filter(Boolean).join('  |  '), fuente()],
  ];
  // Ancho para el texto (centrado): con el logo suelto se deja su ancho libre a ambos lados.
  const pxCentro = px(centro[0], centro[1]) - (suelto && tamLogo ? 2 * (tamLogo.w + 12) : 10);
  lineasCentro.forEach(([texto, f], i) => {
    const celda = combinar(i + 2, centro[0], centro[1]);
    celda.font = f;
    if (i === 0) {
      celda.value = texto;
      celda.alignment = { horizontal: 'center', vertical: 'middle', shrinkToFit: true };
      return;
    }
    // Calibri 10: ~5.6 px por letra. Si no entra en una línea, se parte en renglones y la fila crece.
    const lineas = enRenglones(texto, Math.max(12, Math.floor(Math.max(60, pxCentro) / 5.6)));
    celda.value = lineas.join('\n');
    celda.alignment = { horizontal: 'center', vertical: 'middle', wrapText: lineas.length > 1 };
    if (lineas.length > 1) {
      altos[i] = Math.max(altos[i], 13 * lineas.length + 2);
      hoja.getRow(i + 2).height = altos[i];
    }
  });
  // Logo: centrado en su recuadro, o suelto arriba a la izquierda (después de saber cuánto crecieron las filas).
  if (tamLogo) {
    if (l > 0) {
      hoja.mergeCells(2, 1, 4, l);
      hoja.getCell(2, 1).fill = solido(C.fondoLogo);
    }
    ponerLogo(libro, hoja, m, tamLogo, l > 0 ? anchos.slice(0, l).map((w) => w * 7 + 5) : [tamLogo.w + 12], altos);
  }
  const lineasDerecha = unaLinea ? [`Generado por: ${m.usuario}`, `Fecha: ${cuando}`] : ['Generado por:', m.usuario, `Fecha: ${cuando}`];
  lineasDerecha.forEach((texto, i) => {
    const celda = combinar(i + 2, r, total);
    celda.value = texto;
    celda.font = fuente({ size: 9 });
    celda.alignment = { vertical: 'middle', indent: 1, shrinkToFit: true };
  });
  if (unaLinea) combinar(4, r, total);

  // ── Secciones: "FILTROS DEL REPORTE" y "DETALLE DEL REPORTE" ──
  let fila = 5;
  const seccion = (texto: string) => {
    const celda = combinar(fila, 1, total);
    celda.value = texto;
    celda.font = fuente({ bold: true, color: { argb: C.verde } });
    celda.fill = solido(C.seccion);
    celda.border = caja(C.bordeSeccion);
    celda.alignment = { vertical: 'middle', indent: 0 };
    hoja.getRow(fila++).height = 17;
  };
  seccion('FILTROS DEL REPORTE');
  const filtros = d.filtros.length ? d.filtros : [{ etiqueta: 'Filtros', valor: 'Sin filtros (todos los registros)' }];
  // De a dos por fila (etiqueta | valor | etiqueta | valor); con pocas columnas, de a uno.
  const mitad = total >= 4 ? Math.ceil(total / 2) : total;
  const grupos: [number, number][] = total >= 4 ? [[1, mitad], [mitad + 1, total]] : [[1, total]];
  for (let i = 0; i < filtros.length; i += grupos.length) {
    grupos.forEach(([desde, hasta], j) => {
      const f = filtros[i + j];
      let e = desde; // la etiqueta ocupa columnas hasta ~90 px, dejando al menos una para el valor
      while (e < hasta - 1 && px(desde, e) < 90) e++;
      const etiqueta = combinar(fila, desde, e);
      if (f) etiqueta.fill = solido(C.fondoEtiqueta);
      etiqueta.font = fuente({ bold: true, color: { argb: C.etiqueta } });
      etiqueta.alignment = { vertical: 'middle', indent: 1 };
      const valor = combinar(fila, e + 1, hasta);
      valor.font = fuente();
      valor.alignment = { vertical: 'middle', indent: 1, shrinkToFit: true };
      if (f) {
        etiqueta.value = f.etiqueta;
        valor.value = f.valor;
      }
    });
    hoja.getRow(fila++).height = 15;
  }
  seccion('DETALLE DEL REPORTE');

  // ── Tabla ──
  const filaCabecera = fila;
  const alineacion = (col: ColumnaExport): ExcelJS.Alignment['horizontal'] =>
    col.alinear ?? (col.tipo === 'dinero' || col.tipo === 'entero' ? 'right' : col.tipo === 'fecha' || col.tipo === 'fechaHora' ? 'center' : 'left');
  const cabecera = hoja.getRow(filaCabecera);
  d.columnas.forEach((col, i) => {
    const celda = cabecera.getCell(i + 1);
    celda.value = col.titulo;
    celda.font = fuente({ bold: true, color: { argb: C.blanco } });
    celda.fill = solido(C.verde);
    celda.border = caja(C.borde);
    celda.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  cabecera.height = 19;
  fila++;

  const escribirFila = (valores: Celda[], fondo: string, color: string, negrita = false) => {
    const r = hoja.getRow(fila);
    d.columnas.forEach((col, j) => {
      const celda = r.getCell(j + 1);
      escribirCelda(celda, valores[j] ?? null, col);
      celda.font = fuente({ bold: negrita, color: { argb: color } });
      celda.fill = solido(fondo);
      celda.border = caja(C.borde);
      celda.alignment = { horizontal: alineacion(col), vertical: 'middle', indent: alineacion(col) === 'left' ? 1 : 0 };
    });
    r.height = 15;
    fila++;
  };
  d.filas.forEach((valores, i) => {
    const marca = d.resaltar?.(valores);
    const color = marca ? C.resaltado[marca] : { fondo: i % 2 ? C.cebra : C.blanco, texto: C.texto };
    escribirFila(valores, color.fondo, color.texto);
  });
  if (d.filas.length === 0) {
    const celda = combinar(fila, 1, n);
    celda.value = 'No hay registros para los filtros seleccionados.';
    celda.font = fuente({ italic: true });
    celda.alignment = { horizontal: 'center', vertical: 'middle' };
    celda.border = caja(C.borde);
    hoja.getRow(fila++).height = 18;
  }
  if (d.pie && d.filas.length) {
    // "TOTAL GENERAL" en las primeras columnas vacías del pie.
    let vacias = 0;
    while (vacias < n - 1 && (d.pie[vacias] === '' || d.pie[vacias] === null || d.pie[vacias] === undefined)) vacias++;
    const filaTotal = fila;
    escribirFila(d.pie, C.total, C.verde, true);
    if (vacias > 0) {
      if (vacias > 1) hoja.mergeCells(filaTotal, 1, filaTotal, vacias);
      const celda = hoja.getCell(filaTotal, 1);
      celda.value = 'TOTAL GENERAL';
      celda.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    }
    hoja.getRow(filaTotal).height = 18;
  }
  const ultimaTabla = fila - 1;

  // ── Debajo: "Registros" y el resumen ──
  for (const t of [{ etiqueta: 'Registros', valor: String(d.filas.length) }, ...(d.resumen ?? [])]) {
    const celda = combinar(fila, 1, total);
    celda.value = { richText: [{ text: `${t.etiqueta}: `, font: fuente({ size: 9, bold: true }) }, { text: t.valor, font: fuente({ size: 9 }) }] };
    hoja.getRow(fila++).height = 15;
  }
  if (d.nota) {
    const celda = combinar(fila, 1, total);
    celda.value = d.nota;
    celda.font = fuente({ size: 9, italic: true });
    fila++;
  }

  hoja.autoFilter = { from: { row: filaCabecera, column: 1 }, to: { row: Math.max(filaCabecera, ultimaTabla), column: n } };
  hoja.views = [{ state: 'frozen', ySplit: filaCabecera }];
  hoja.pageSetup.printTitlesRow = `${filaCabecera}:${filaCabecera}`;
  hoja.pageSetup.printArea = `A1:${letra(total)}${fila - 1}`;
  return hoja;
}

/** Tamaño del logo en px: como máximo 60 x 60, sin deformarlo. */
function tamanoLogo(m: MembreteReporte): { w: number; h: number } | null {
  const medida = m.logo ? medidasImagen(m.logo) : null;
  if (!medida) return null;
  const escala = Math.min(60 / medida.ancho, 60 / medida.alto, 1);
  return { w: Math.round(medida.ancho * escala), h: Math.round(medida.alto * escala) };
}

/**
 * Pone el logo centrado en un recuadro de columnas (`pxCols`, desde la columna A) y filas 2 a 4.
 * Se ubica en EMU exactos (columna/fila + desplazamiento).
 */
function ponerLogo(libro: ExcelJS.Workbook, hoja: ExcelJS.Worksheet, m: MembreteReporte, { w, h }: { w: number; h: number }, pxCols: number[], altos: number[]) {
  if (!m.logo) return;
  const pxFilas = altos.map((pt) => pt * PX_POR_PT);
  const anchoCaja = pxCols.reduce((s, x) => s + x, 0);
  const altoCaja = pxFilas.reduce((s, x) => s + x, 0);
  const ubicar = (medidas: number[], offset: number, base: number) => {
    let i = 0;
    while (i < medidas.length - 1 && offset >= medidas[i]) offset -= medidas[i++];
    return { indice: base + i, desplazamiento: Math.round(Math.max(0, offset) * EMU_POR_PX) };
  };
  const x = ubicar(pxCols, (anchoCaja - w) / 2, 0);
  const y = ubicar(pxFilas, (altoCaja - h) / 2, 1); // fila 2 = índice 1
  const imagen = libro.addImage({ buffer: m.logo as unknown as ExcelJS.Buffer, extension: m.logoTipo === 'image/png' ? 'png' : 'jpeg' });
  hoja.addImage(imagen, {
    tl: { nativeCol: x.indice, nativeColOff: x.desplazamiento, nativeRow: y.indice, nativeRowOff: y.desplazamiento } as unknown as ExcelJS.Anchor,
    ext: { width: w, height: h },
    editAs: 'oneCell',
  });
}

/** Parte un texto en renglones de hasta `max` letras, sin cortar palabras. */
function enRenglones(texto: string, max: number) {
  const lineas: string[] = [];
  for (const palabra of texto.split(/\s+/)) {
    const ultima = lineas.at(-1);
    if (ultima !== undefined && `${ultima} ${palabra}`.length <= max) lineas[lineas.length - 1] = `${ultima} ${palabra}`;
    else lineas.push(palabra);
  }
  return lineas;
}

const dos = (n: number) => String(n).padStart(2, '0');

function letra(columna: number) {
  let s = '';
  for (let c = columna; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s;
  return s;
}

/** Escribe un valor con su formato: fechas como fecha de Excel, montos con 2 decimales. */
export function escribirCelda(celda: ExcelJS.Cell, v: Celda, col?: ColumnaExport) {
  if (v instanceof Date) {
    // Excel no tiene zona horaria: se guarda la hora local tal cual.
    celda.value = new Date(v.getTime() - v.getTimezoneOffset() * 60_000);
    celda.numFmt = col?.tipo === 'fechaHora' ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy';
    return;
  }
  celda.value = v;
  if (typeof v === 'number') celda.numFmt = col?.tipo === 'dinero' ? '#,##0.00' : '0';
}

/** Ancho y alto de un PNG o JPG (para ubicar el logo sin deformarlo). */
export function medidasImagen(b: Buffer): { ancho: number; alto: number } | null {
  if (b.length > 24 && b.toString('hex', 0, 8) === '89504e470d0a1a0a') return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marca = b[i + 1];
      const largo = b.readUInt16BE(i + 2);
      if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
        return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
      }
      i += 2 + largo;
    }
  }
  return null;
}
