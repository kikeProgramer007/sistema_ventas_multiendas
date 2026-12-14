import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import ExcelJS from 'exceljs';
import { PrismaService } from '../../core/database/prisma.service.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { ConfiguracionService } from '../../sistema/configuracion/configuracion.service.js';
import { aCentavos, aMonto } from '../../shared/utilidades/dinero.js';
import { EMPAQUES, leerEmpaque, nombreEmpaque, type Empaque } from './empaques.js';
import { asegurarCoberturaLotes } from '../inventario/inventario.js';

/** Máximo de filas por archivo (una farmacia grande tiene unos pocos miles de productos). */
export const MAXIMO_FILAS_IMPORTAR = 5000;
export const MAXIMO_BYTES_IMPORTAR = 10 * 1024 * 1024;

type Clave =
  | 'codigo'
  | 'descripcion'
  | 'nombreGenerico'
  | 'tipo'
  | 'presentacion'
  | 'laboratorio'
  | 'precioCompra'
  | 'precio'
  | 'stockMinimo'
  | 'empaque'
  | 'unidadesPorTira'
  | 'precioTira'
  | 'cantidad';

const NOMBRES_EMPAQUE = EMPAQUES.map((e) => nombreEmpaque(e).replace(/^./, (l) => l.toUpperCase()));

/** Columnas de la plantilla (el orden es libre: se reconocen por el título). */
const COLUMNAS: {
  clave: Clave;
  titulo: string;
  alias?: string;
  ancho: number;
  obligatoria?: boolean;
  nota: string;
  texto?: boolean;
}[] = [
  {
    clave: 'codigo',
    titulo: 'Código',
    ancho: 18,
    obligatoria: true,
    texto: true,
    nota: 'Código de barras o código interno. Si ya existe, el producto se ACTUALIZA.',
  },
  {
    clave: 'descripcion',
    titulo: 'Descripción',
    ancho: 40,
    obligatoria: true,
    nota: 'Nombre del producto (ej: Paracetamol 500 mg).',
  },
  {
    clave: 'tipo',
    titulo: 'Tipo',
    ancho: 18,
    obligatoria: true,
    nota: 'Elige de la lista o escribe uno nuevo (se crea solo).',
  },
  {
    clave: 'presentacion',
    titulo: 'Presentación',
    ancho: 18,
    obligatoria: true,
    nota: 'Elige de la lista o escribe una nueva (se crea sola).',
  },
  {
    clave: 'laboratorio',
    titulo: 'Laboratorio',
    ancho: 20,
    obligatoria: true,
    nota: 'Elige de la lista o escribe uno nuevo (se crea solo).',
  },
  {
    clave: 'precioCompra',
    titulo: 'Precio compra (Bs)',
    ancho: 14,
    nota: 'Lo que te cuesta UNA unidad. Sirve para calcular la ganancia.',
  },
  {
    clave: 'precio',
    titulo: 'Precio venta (Bs)',
    ancho: 14,
    obligatoria: true,
    nota: 'Precio de venta de UNA unidad. Ej: 0.50',
  },
  { clave: 'stockMinimo', titulo: 'Stock mínimo', ancho: 11, nota: 'Opcional (por defecto 10). Avisa cuando queda poco.' },
  {
    clave: 'empaque',
    titulo: 'Empaque',
    ancho: 12,
    nota: `Opcional (por defecto Tira). Cómo se vende además de la unidad: ${NOMBRES_EMPAQUE.join(', ')}.`,
  },
  {
    clave: 'unidadesPorTira',
    titulo: 'Unidades por empaque',
    alias: 'Unidades por tira',
    ancho: 12,
    nota: 'Opcional. Déjalo vacío si solo se vende por unidad. Ej: 30 si el frasco trae 30 cápsulas.',
  },
  {
    clave: 'precioTira',
    titulo: 'Precio del empaque (Bs)',
    alias: 'Precio por tira',
    ancho: 13,
    nota: 'Obligatorio si indicaste unidades por empaque. Precio del empaque completo.',
  },
  {
    clave: 'cantidad',
    titulo: 'Stock inicial (unidades)',
    ancho: 14,
    nota: 'Unidades iniciales de un producto nuevo o sin existencias ni historial de inventario.',
  },
  {
    clave: 'nombreGenerico',
    titulo: 'Nombre genérico',
    alias: 'Genérico',
    ancho: 22,
    nota: 'Opcional. Principio activo (ej: Ibuprofeno para Mebidox). También se busca por este nombre.',
  },
];
const OBLIGATORIAS_CREAR: Clave[] = ['descripcion', 'tipo', 'presentacion', 'laboratorio', 'precio'];
const NOMBRE_CAMPO: Record<Clave, string> = Object.fromEntries(COLUMNAS.map((c) => [c.clave, c.titulo])) as Record<
  Clave,
  string
>;

export type AccionFila = 'crear' | 'actualizar' | 'sin_cambios' | 'error';
export interface FilaRevisada {
  fila: number;
  codigo: string;
  descripcion: string;
  accion: AccionFila;
  errores: string[];
  avisos: string[];
  /** Campos que cambian (al actualizar). */
  cambios: string[];
  stockOmitido?: boolean;
  /** Unidades que se cargarán como stock inicial. */
  stock: { cantidad: number; costo: string } | null;
}

interface FilaInterna extends FilaRevisada {
  datos?: {
    productoId: number | null;
    descripcion: string;
    nombreGenerico: string;
    tipo: string;
    presentacion: string;
    laboratorio: string;
    precio: number;
    stockMinimo: number;
    precioCompra: number;
    empaque: Empaque;
    unidadesPorTira: number;
    precioTira: number | null;
    stock: { cantidad: number; costo: number } | null;
  };
}

type Catalogo = 'tipo' | 'presentacion' | 'laboratorio';
interface Analisis {
  filas: FilaInterna[];
  nuevos: Record<Catalogo, Set<string>>;
}

// Un producto agotado conserva su historial. Las ventas de servicios no tienen producto.
const SIN_INVENTARIO = {
  activo: true,
  existencia: 0,
  detallesCompra: { none: {} },
  detalles: { none: {} },
  ajustes: { none: {} },
  lotes: { none: {} },
} satisfies Prisma.ProductoWhereInput;

/** Sin tildes, minúsculas y espacios simples: "  Analgésico " = "analgesico". */
const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Importación masiva de productos desde Excel: plantilla, revisión (vista previa sin guardar nada)
 * y confirmación. Los productos que ya existen (mismo código) se actualizan; los tipos,
 * presentaciones y laboratorios que no existen se crean; el stock entra como inventario inicial.
 */
@Injectable()
export class ImportacionProductosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
    private readonly configuracion: ConfiguracionService,
  ) {}

  // ---------------------------------------------------------------------------
  // Plantilla

  /** Plantilla .xlsx con listas desplegables. Con `conProductos`, viene llena con los productos actuales (para actualizarlos). */
  async plantilla(conProductos: boolean): Promise<Buffer> {
    const repuestos = (await this.prisma.tienda.findUniqueOrThrow({ where: { id: 1 } })).rubro === 'REPUESTOS';
    const columnas = COLUMNAS.map((c) => {
      if (!repuestos) return c;
      if (c.clave === 'laboratorio') return { ...c, titulo: 'Marca', obligatoria: false, nota: 'Marca del repuesto' };
      if (c.clave === 'nombreGenerico') return { ...c, titulo: 'Número de parte', nota: 'Referencia del fabricante' };
      return c;
    });
    const [tipos, presentaciones, laboratorios, farmacia] = await Promise.all([
      this.prisma.tipo.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' }, select: { nombre: true } }),
      this.prisma.presentacion.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' }, select: { nombre: true } }),
      repuestos
        ? this.prisma.marca.findMany({ orderBy: { nombre: 'asc' }, select: { nombre: true } })
        : this.prisma.laboratorio.findMany({
            where: { activo: true },
            orderBy: { nombre: 'asc' },
            select: { nombre: true },
          }),
      this.configuracion.obtener(),
    ]);
    const libro = new ExcelJS.Workbook();
    libro.creator = farmacia.nombre;
    libro.created = new Date();

    const hoja = libro.addWorksheet('Productos', { views: [{ state: 'frozen', ySplit: 1 }] });
    hoja.columns = columnas.map((c) => {
      const titulo = c.obligatoria ? `${c.titulo} *` : c.titulo;
      // El ancho cubre el título completo y el botón del filtro, sin partir el nombre.
      return {
        header: titulo,
        key: c.clave,
        width: Math.max(c.ancho, titulo.length + 6),
        style: c.texto ? { numFmt: '@' } : {},
      };
    });
    const encabezado = hoja.getRow(1);
    encabezado.height = 26;
    encabezado.eachCell((celda, n) => {
      const col = columnas[n - 1];
      celda.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      celda.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: col.obligatoria ? 'FF1E3A4C' : 'FF2F5470' },
      };
      celda.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false, indent: 1 };
      celda.border = {
        top: { style: 'thin', color: { argb: 'FF163040' } },
        left: { style: 'thin', color: { argb: 'FF163040' } },
        bottom: { style: 'thin', color: { argb: 'FF163040' } },
        right: { style: 'thin', color: { argb: 'FF163040' } },
      };
      celda.note = col.nota;
    });
    hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };

    if (conProductos) {
      const productos = await this.prisma.producto.findMany({
        where: { activo: true },
        orderBy: { descripcion: 'asc' },
        include: {
          tipo: true,
          presentacion: true,
          farmacia: { include: { laboratorio: true } },
          repuesto: { include: { marca: true, ubicacion: true } },
        },
      });
      for (const p of productos) {
        hoja.addRow({
          codigo: p.codigo,
          descripcion: p.descripcion,
          nombreGenerico: p.farmacia?.nombreGenerico || p.repuesto?.parte || null,
          tipo: p.tipo.nombre,
          presentacion: p.presentacion.nombre,
          laboratorio: p.farmacia?.laboratorio.nombre ?? p.repuesto?.marca?.nombre ?? '',
          precioCompra: p.precioCompraCentavos / 100,
          precio: p.precioCentavos / 100,
          stockMinimo: p.stockMinimo,
          empaque: p.unidadesPorTira > 1 ? NOMBRES_EMPAQUE[EMPAQUES.indexOf(leerEmpaque(p.empaque) ?? 'TIRA')] : null,
          unidadesPorTira: p.unidadesPorTira || null,
          precioTira: p.precioTiraCentavos === null ? null : p.precioTiraCentavos / 100,
        });
      }
    } else {
      hoja.addRow(
        repuestos
          ? {
              codigo: 'REP-001',
              descripcion: 'Filtro de aceite (EJEMPLO: borra esta fila)',
              tipo: 'Filtros',
              presentacion: 'Pieza',
              precioCompra: 80,
              precio: 110,
              stockMinimo: 2,
            }
          : {
              codigo: '7750001000017',
              descripcion: 'Paracetamol 500 mg (EJEMPLO: borra esta fila)',
              nombreGenerico: 'Paracetamol',
              tipo: tipos[0]?.nombre ?? 'Analgésico',
              presentacion: presentaciones[0]?.nombre ?? 'Tableta',
              laboratorio: laboratorios[0]?.nombre ?? 'Genérico',
              precioCompra: 0.2,
              precio: 0.5,
              stockMinimo: 10,
              empaque: 'Tira',
              unidadesPorTira: 12,
              precioTira: 5,
              cantidad: 100,
            },
      );
    }

    // Formatos y listas desplegables (permiten escribir otro valor: se crea al importar).
    const filas = Math.max(hoja.rowCount + 200, 1000);
    const listas = libro.addWorksheet('Listas', { state: 'veryHidden' });
    const llenar = (col: number, titulo: string, valores: { nombre: string }[]) => {
      listas.getCell(1, col).value = titulo;
      valores.forEach((v, i) => (listas.getCell(i + 2, col).value = v.nombre));
      return valores.length;
    };
    const rangos: Partial<Record<Clave, string>> = {};
    const nT = llenar(1, 'Tipos', tipos),
      nP = llenar(2, 'Presentaciones', presentaciones),
      nL = llenar(3, repuestos ? 'Marcas' : 'Laboratorios', laboratorios);
    if (nT) rangos.tipo = `Listas!$A$2:$A$${nT + 1}`;
    if (nP) rangos.presentacion = `Listas!$B$2:$B$${nP + 1}`;
    if (nL) rangos.laboratorio = `Listas!$C$2:$C$${nL + 1}`;
    columnas.forEach((c, i) => {
      const letra = hoja.getColumn(i + 1).letter;
      for (let f = 2; f <= filas; f++) {
        const celda = hoja.getCell(`${letra}${f}`);
        if (rangos[c.clave]) {
          celda.dataValidation = { type: 'list', allowBlank: true, formulae: [rangos[c.clave]!], showErrorMessage: false };
        } else if (c.clave === 'empaque') {
          celda.dataValidation = {
            type: 'list',
            allowBlank: true,
            formulae: [`"${NOMBRES_EMPAQUE.join(',')}"`],
            showErrorMessage: true,
          };
        } else if (['precio', 'precioCompra', 'precioTira'].includes(c.clave)) {
          celda.numFmt = '#,##0.00';
        } else if (c.texto) {
          celda.numFmt = '@';
        }
      }
    });

    // Instrucciones
    const ayuda = libro.addWorksheet('Instrucciones');
    ayuda.getColumn(1).width = 26;
    ayuda.getColumn(2).width = 90;
    ayuda.addRow([`Importar productos · ${farmacia.nombre}`]).font = { bold: true, size: 14 };
    ayuda.addRow([]);
    const pasos = [
      ['1.', 'Llena la hoja "Productos": una fila por producto. No cambies los títulos de la primera fila.'],
      [
        '2.',
        'Las columnas verdes (*) son obligatorias para productos NUEVOS. Las azules son opcionales; las grises cargan stock.',
      ],
      [
        '3.',
        'Si el código ya existe en el sistema, el producto se ACTUALIZA con los datos de la fila (las celdas vacías no cambian nada).',
      ],
      [
        '4.',
        repuestos
          ? 'Selecciona tipo, presentación y marca de las listas o ingresa valores nuevos.'
          : 'Tipo, Presentación y Laboratorio: elige de la lista o escribe uno nuevo; se crea automáticamente.',
      ],
      [
        '5.',
        'Indica el stock inicial en unidades. Solo se carga en productos nuevos o sin existencias, compras, ventas, lotes ni ajustes. Para reponer usa Nueva compra.',
      ],
      ['6.', 'En el sistema: Productos > Importar > elige este archivo. Verás una vista previa antes de guardar.'],
    ];
    for (const p of pasos) ayuda.addRow(p).alignment = { wrapText: true, vertical: 'top' };
    ayuda.addRow([]);
    ayuda.addRow(['Columna', 'Qué poner']).font = { bold: true };
    for (const c of columnas)
      ayuda.addRow([c.obligatoria ? `${c.titulo} *` : c.titulo, c.nota]).alignment = { wrapText: true, vertical: 'top' };

    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  // ---------------------------------------------------------------------------
  // Revisión (no guarda nada)

  async revisar(archivo: unknown) {
    return this.resultado(await this.analizar(archivo));
  }

  // ---------------------------------------------------------------------------
  // Confirmación: vuelve a revisar el mismo archivo y guarda las filas válidas.

  async importar(archivo: unknown) {
    const analisis = await this.analizar(archivo);
    const { filas } = analisis;
    const validas = filas.filter((f) => f.accion === 'crear' || f.accion === 'actualizar');
    if (!validas.length)
      throw new BadRequestException(
        analisis.filas.some((f) => f.errores.length)
          ? 'No hay filas para importar: corrige los errores del archivo.'
          : 'No hay cambios para importar.',
      );

    const ids = await this.prisma.$transaction(
      async (tx) => {
        // Catálogos: se buscan por nombre (sin tildes ni mayúsculas) y se crean los que faltan.
        const ids = {
          tipo: new Map<string, number>(),
          presentacion: new Map<string, number>(),
          laboratorio: new Map<string, number>(),
        };
        const [tipos, presentaciones, laboratorios] = await Promise.all([
          tx.tipo.findMany({ where: { activo: true } }),
          tx.presentacion.findMany({ where: { activo: true } }),
          tx.laboratorio.findMany({ where: { activo: true } }),
        ]);
        tipos.forEach((x) => ids.tipo.set(normalizar(x.nombre), x.id));
        presentaciones.forEach((x) => ids.presentacion.set(normalizar(x.nombre), x.id));
        laboratorios.forEach((x) => ids.laboratorio.set(normalizar(x.nombre), x.id));
        const idDe = async (cat: Catalogo, nombre: string) => {
          const clave = normalizar(nombre);
          const existente = ids[cat].get(clave);
          if (existente) return existente;
          const creado =
            cat === 'tipo'
              ? await tx.tipo.create({ data: { nombre } })
              : cat === 'presentacion'
                ? await tx.presentacion.create({ data: { nombre, nombreCorto: nombre.slice(0, 20) } })
                : await tx.laboratorio.create({ data: { nombre } });
          ids[cat].set(clave, creado.id);
          return creado.id;
        };

        const tienda = await tx.tienda.findUniqueOrThrow({ where: { id: 1 } });
        const tocados: number[] = [];
        for (const f of validas) {
          const d = f.datos!;
          const datos = {
            descripcion: d.descripcion,

            precioCentavos: d.precio,
            precioCompraCentavos: d.precioCompra,
            stockMinimo: d.stockMinimo,
            empaque: d.empaque,
            unidadesPorTira: d.unidadesPorTira,
            precioTiraCentavos: d.precioTira,
            tipoId: await idDe('tipo', d.tipo),
            presentacionId: await idDe('presentacion', d.presentacion),
          };
          let id = d.productoId;
          if (id === null) {
            id = (await tx.producto.create({ data: { codigo: f.codigo, ...datos, existencia: d.stock?.cantidad ?? 0 } })).id;
          } else if (d.stock) {
            // Volver a comprobar al escribir por si otra caja registró un movimiento.
            const cambio = await tx.producto.updateMany({
              where: { id, codigo: f.codigo, ...SIN_INVENTARIO },
              data: { ...datos, existencia: d.stock.cantidad },
            });
            if (!cambio.count)
              throw new ConflictException(`Cambió el inventario de ${f.codigo}. Vuelve a revisar el Excel.`);
          } else {
            await tx.producto.update({ where: { id }, data: datos });
          }
          // El stock de la carga inicial queda en un lote (sin vencimiento), con su costo.
          if (d.stock) await asegurarCoberturaLotes(tx, id);
          if (tienda.rubro === 'FARMACIA') {
            const ficha = { nombreGenerico: d.nombreGenerico, laboratorioId: await idDe('laboratorio', d.laboratorio) };
            await tx.productoFarmacia.upsert({
              where: { productoId: id },
              create: { productoId: id, ...ficha },
              update: ficha,
            });
          } else {
            const marcaId = d.laboratorio
              ? (await tx.marca.upsert({ where: { nombre: d.laboratorio }, create: { nombre: d.laboratorio }, update: {} }))
                  .id
              : null;
            const ficha = { marcaId, parte: d.nombreGenerico };
            await tx.productoRepuesto.upsert({
              where: { productoId: id },
              create: { productoId: id, ...ficha, oem: '', procedencia: '' },
              update: ficha,
            });
          }
          tocados.push(id);
        }
        return tocados;
      },
      { timeout: 120_000 },
    );

    this.eventos.emitir('productos:actualizados', { ids, motivo: 'edicion' });
    const r = this.resultado(analisis);
    return {
      creados: r.resumen.crear,
      actualizados: r.resumen.actualizar,
      omitidos: r.resumen.error + r.resumen.sin_cambios,
      lotes: r.resumen.conStock,
      catalogosNuevos: r.catalogosNuevos,
    };
  }

  // ---------------------------------------------------------------------------

  private resultado({ filas, nuevos }: Analisis) {
    const cuenta = (a: AccionFila) => filas.filter((f) => f.accion === a).length;
    return {
      resumen: {
        total: filas.length,
        crear: cuenta('crear'),
        actualizar: cuenta('actualizar'),
        sin_cambios: cuenta('sin_cambios'),
        error: cuenta('error'),
        stockOmitido: filas.filter((f) => f.stockOmitido && !f.errores.length).length,
        conStock: filas.filter((f) => (f.accion === 'crear' || f.accion === 'actualizar') && f.stock).length,
      },
      catalogosNuevos: {
        tipos: [...nuevos.tipo],
        presentaciones: [...nuevos.presentacion],
        laboratorios: [...nuevos.laboratorio],
      },
      filas: filas.map(({ datos: _datos, ...f }) => f),
    };
  }

  /** Lee el Excel y valida cada fila contra la base (sin guardar). */
  private async analizar(archivo: unknown): Promise<Analisis> {
    if (archivo && typeof archivo === 'object' && 'excedido' in archivo) {
      throw new BadRequestException(`El archivo pesa demasiado (máximo ${MAXIMO_BYTES_IMPORTAR / 1024 / 1024} MB).`);
    }
    if (!Buffer.isBuffer(archivo) || archivo.length === 0)
      throw new BadRequestException('Elige el archivo Excel (.xlsx) con los productos.');
    const libro = new ExcelJS.Workbook();
    try {
      await libro.xlsx.load(archivo as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException(
        'No se pudo leer el archivo. Debe ser un Excel .xlsx (si es .xls o .csv, ábrelo en Excel y guárdalo como .xlsx).',
      );
    }
    const hoja = libro.getWorksheet('Productos') ?? libro.worksheets.find((h) => h.state === 'visible');
    if (!hoja) throw new BadRequestException('El archivo no tiene hojas.');

    // Columnas por su título (el orden no importa; acepta "Código *", "codigo", etc.)
    const repuestos = (await this.prisma.tienda.findUniqueOrThrow({ where: { id: 1 } })).rubro === 'REPUESTOS';
    const columna = new Map<Clave, number>();
    hoja.getRow(1).eachCell((celda, n) => {
      const titulo = normalizar(textoDe(celda.value).replace('*', ''));
      if (repuestos && titulo === normalizar('Marca')) {
        columna.set('laboratorio', n);
        return;
      }
      if (repuestos && titulo === normalizar('Número de parte')) {
        columna.set('nombreGenerico', n);
        return;
      }
      const col = COLUMNAS.find((c) =>
        [c.titulo, c.alias].some((t) => t && (normalizar(t) === titulo || titulo.startsWith(normalizar(t).split(' (')[0]))),
      );
      if (col && !columna.has(col.clave)) columna.set(col.clave, n);
    });
    if (!columna.has('codigo')) {
      throw new BadRequestException('No se encontró la columna "Código" en la primera fila. Usa la plantilla del sistema.');
    }

    const [inicializables, productos, tipos, presentaciones, laboratorios] = await Promise.all([
      columna.has('cantidad') ? this.prisma.producto.findMany({ where: SIN_INVENTARIO, select: { id: true } }) : [],
      this.prisma.producto.findMany({
        include: {
          tipo: true,
          presentacion: true,
          farmacia: { include: { laboratorio: true } },
          repuesto: { include: { marca: true, ubicacion: true } },
        },
      }),
      this.prisma.tipo.findMany({ where: { activo: true }, select: { nombre: true } }),
      this.prisma.presentacion.findMany({ where: { activo: true }, select: { nombre: true } }),
      this.prisma.laboratorio.findMany({ where: { activo: true }, select: { nombre: true } }),
    ]);
    const sinInventario = new Set(inicializables.map((p) => p.id));
    const porCodigo = new Map(productos.map((p) => [p.codigo, p]));
    const existentes: Record<Catalogo, Map<string, string>> = {
      tipo: new Map(tipos.map((x) => [normalizar(x.nombre), x.nombre])),
      presentacion: new Map(presentaciones.map((x) => [normalizar(x.nombre), x.nombre])),
      laboratorio: new Map(laboratorios.map((x) => [normalizar(x.nombre), x.nombre])),
    };
    const originales = {
      tipo: new Set(existentes.tipo.keys()),
      presentacion: new Set(existentes.presentacion.keys()),
      laboratorio: new Set(existentes.laboratorio.keys()),
    };
    const ARTICULO: Record<Catalogo, string> = {
      tipo: 'el tipo',
      presentacion: 'la presentación',
      laboratorio: 'el laboratorio',
    };
    const vistos = new Map<string, number>();
    const filas: FilaInterna[] = [];

    for (let n = 2; n <= hoja.rowCount; n++) {
      const fila = hoja.getRow(n);
      const valor = (c: Clave) => (columna.has(c) ? fila.getCell(columna.get(c)!).value : null);
      const texto = (c: Clave) => textoDe(valor(c)).replace(/\s+/g, ' ').trim();
      if (COLUMNAS.every((c) => !texto(c.clave))) continue; // fila vacía
      if (filas.length >= MAXIMO_FILAS_IMPORTAR) {
        throw new BadRequestException(
          `El archivo tiene más de ${MAXIMO_FILAS_IMPORTAR} productos. Divídelo en varios archivos.`,
        );
      }

      const codigo = texto('codigo');
      const r: FilaInterna = {
        fila: n,
        codigo,
        descripcion: texto('descripcion'),
        accion: 'error',
        errores: [],
        avisos: [],
        cambios: [],
        stock: null,
      };
      filas.push(r);
      const error = (m: string) => r.errores.push(m);
      // Catálogos nuevos de esta fila: si la fila es válida, las siguientes los usan sin volver a avisar.
      const pendientes: [Catalogo, string][] = [];

      if (!codigo) error('Falta el código');
      else if (codigo.length > 50) error('El código tiene más de 50 caracteres');
      else if (vistos.has(codigo)) error(`Código repetido: ya está en la fila ${vistos.get(codigo)}`);
      else vistos.set(codigo, n);

      const actual = codigo ? porCodigo.get(codigo) : undefined;
      if (actual && !actual.activo) error('El código pertenece a un producto eliminado (desactivado)');
      const existe = !!actual && actual.activo;
      if (!r.descripcion && actual) r.descripcion = actual.descripcion;

      // Obligatorios al crear; al actualizar, vacío = se mantiene.
      if (!existe)
        for (const c of OBLIGATORIAS_CREAR)
          if (!(repuestos && c === 'laboratorio') && !texto(c)) error(`Falta ${NOMBRE_CAMPO[c]}`);
      if (texto('descripcion').length > 200) error('La descripción tiene más de 200 caracteres');
      if (texto('nombreGenerico').length > 150) error('El nombre genérico tiene más de 150 caracteres');

      const monto = (c: Clave, positivo = true): number | null | undefined => {
        const t = texto(c)
          .replace(/^bs\.?\s*/i, '')
          .replace(',', '.');
        if (!t) return undefined;
        const num = typeof valor(c) === 'number' ? Math.round((valor(c) as number) * 100) / 100 : Number(t);
        try {
          const centavos = aCentavos(String(num));
          if (positivo && centavos <= 0) throw new Error();
          return centavos;
        } catch {
          error(`${NOMBRE_CAMPO[c]} no válido: "${texto(c)}"`);
          return null;
        }
      };
      const entero = (c: Clave, min: number, max: number): number | null | undefined => {
        const t = texto(c);
        if (!t) return undefined;
        const num = Number(t);
        if (!Number.isInteger(num) || num < min || num > max) {
          error(`${NOMBRE_CAMPO[c]} debe ser un número entero entre ${min} y ${max}: "${t}"`);
          return null;
        }
        return num;
      };
      const catalogo = (c: Catalogo, actualNombre: string | undefined) => {
        const t = texto(c);
        if (!t) return actualNombre ?? '';
        if (t.length > 80) {
          error(`${NOMBRE_CAMPO[c]} tiene más de 80 caracteres`);
          return t;
        }
        const nombre = existentes[c].get(normalizar(t));
        if (nombre) return nombre;
        r.avisos.push(`Se creará ${ARTICULO[c]} "${t}"`);
        pendientes.push([c, t]);
        return t;
      };

      const precio = monto('precio');
      const precioCompra = monto('precioCompra', false);
      const stockMinimo = entero('stockMinimo', 0, 100_000);
      const unidades = entero('unidadesPorTira', 2, 10_000);
      const precioTira = monto('precioTira');
      const tipo = catalogo('tipo', actual?.tipo.nombre);
      const presentacion = catalogo('presentacion', actual?.presentacion.nombre);
      const laboratorio = repuestos
        ? texto('laboratorio') || actual?.repuesto?.marca?.nombre || ''
        : catalogo('laboratorio', actual?.farmacia?.laboratorio.nombre);

      const empaqueTexto = texto('empaque');
      const empaque = empaqueTexto ? leerEmpaque(empaqueTexto) : null;
      if (empaqueTexto && !empaque) error(`Empaque no válido: "${empaqueTexto}". Usa ${NOMBRES_EMPAQUE.join(', ')}`);
      const empaqueFinal = empaque ?? leerEmpaque(actual?.empaque ?? '') ?? 'TIRA';
      const unidadesFinal = unidades ?? actual?.unidadesPorTira ?? 0;
      const precioTiraFinal = precioTira === undefined ? (actual?.precioTiraCentavos ?? null) : precioTira;
      if (unidadesFinal > 1 && (precioTiraFinal === null || precioTiraFinal === undefined))
        error('Para vender por empaque, indica el precio del empaque');
      if ((precioTiraFinal ?? null) !== null && unidadesFinal <= 1)
        error('Para vender por empaque, las unidades del empaque deben ser más de 1');

      const cantidad = entero('cantidad', 1, 1_000_000);
      if (cantidad && !r.errores.length) {
        if (!actual || sinInventario.has(actual.id)) {
          r.stock = { cantidad, costo: aMonto(precioCompra ?? actual?.precioCompraCentavos ?? 0) };
        } else {
          r.stockOmitido = true;
          r.avisos.push(
            actual.existencia !== 0
              ? 'Stock omitido porque el producto ya tiene existencias.'
              : 'Stock omitido porque el producto ya tiene historial de inventario.',
          );
        }
      }

      if (r.errores.length) {
        r.avisos = r.avisos.filter((a) => !a.startsWith('Se creará'));
        continue;
      }
      for (const [c, t] of pendientes) existentes[c].set(normalizar(t), t);
      const d: NonNullable<FilaInterna['datos']> = {
        productoId: existe ? actual.id : null,
        descripcion: texto('descripcion') || actual!.descripcion,
        // Vacío al actualizar = se mantiene el que tenía.
        nombreGenerico: texto('nombreGenerico') || actual?.farmacia?.nombreGenerico || actual?.repuesto?.parte || '',
        tipo,
        presentacion,
        laboratorio,
        precio: (precio ?? actual!.precioCentavos)!,
        precioCompra: precioCompra ?? actual?.precioCompraCentavos ?? 0,
        stockMinimo: stockMinimo ?? actual?.stockMinimo ?? 10,
        empaque: empaqueFinal,
        unidadesPorTira: unidadesFinal > 1 ? unidadesFinal : 0,
        precioTira: unidadesFinal > 1 ? (precioTiraFinal ?? null) : null,
        stock: r.stock ? { cantidad: r.stock.cantidad, costo: precioCompra ?? actual?.precioCompraCentavos ?? 0 } : null,
      };
      r.datos = d;
      if (!existe) {
        r.accion = 'crear';
        continue;
      }
      const cambio = (campo: string, antes: unknown, despues: unknown) => {
        if (antes !== despues) r.cambios.push(campo);
      };
      cambio('Descripción', actual.descripcion, d.descripcion);
      cambio('Nombre genérico', actual.farmacia?.nombreGenerico ?? actual.repuesto?.parte ?? '', d.nombreGenerico);
      cambio('Precio de venta', actual.precioCentavos, d.precio);
      cambio('Precio de compra', actual.precioCompraCentavos, d.precioCompra);
      cambio('Tipo', actual.tipo.nombre, d.tipo);
      cambio('Presentación', actual.presentacion.nombre, d.presentacion);
      cambio('Laboratorio', actual.farmacia?.laboratorio.nombre ?? actual.repuesto?.marca?.nombre ?? '', d.laboratorio);
      cambio('Stock mínimo', actual.stockMinimo, d.stockMinimo);
      cambio('Empaque', actual.empaque, d.empaque);
      cambio('Unidades por empaque', actual.unidadesPorTira, d.unidadesPorTira);
      cambio('Precio del empaque', actual.precioTiraCentavos, d.precioTira);
      const precioAntes = aMonto(actual.precioCentavos),
        precioDespues = aMonto(d.precio);
      if (precioAntes !== precioDespues)
        r.cambios[r.cambios.indexOf('Precio de venta')] = `Precio ${precioAntes} → ${precioDespues}`;
      r.accion = r.cambios.length || r.stock ? 'actualizar' : 'sin_cambios';
    }
    if (!filas.length)
      throw new BadRequestException('El archivo no tiene productos: llena la hoja "Productos" desde la fila 2.');
    // Catálogos que se crearán: solo los que usan filas que sí se importan.
    const nuevos = { tipo: new Set<string>(), presentacion: new Set<string>(), laboratorio: new Set<string>() };
    for (const f of filas) {
      if (!f.datos) continue;
      for (const c of ['tipo', 'presentacion', 'laboratorio'] as const)
        if (!(repuestos && c === 'laboratorio') && !originales[c].has(normalizar(f.datos[c]))) nuevos[c].add(f.datos[c]);
    }
    return { filas, nuevos };
  }
}

/** Texto de una celda de ExcelJS (texto, número, fórmula, texto enriquecido, hipervínculo). */
function textoDe(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isInteger(v) ? v.toFixed(0) : String(v);
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('result' in v) return textoDe(v.result as ExcelJS.CellValue);
    if ('text' in v) return String(v.text);
  }
  return '';
}
