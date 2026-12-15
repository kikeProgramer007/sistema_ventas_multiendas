import type { Prisma } from '../generated/prisma/client.js';
import type { ProductoDto } from '../comercial/productos/productos.schemas.js';

/**
 * Contrato de rubro: lo único que el código común (comercial, sistema) sabe de un rubro.
 *
 * Regla de dependencias (la verifica src/rubros/arquitectura.spec.ts):
 * - comercial, sistema, core y shared NUNCA importan rubros/farmacia ni rubros/repuestos.
 *   Piden el rubro activo con `rubroActivo()` (sistema/rubros/perfil.ts) y usan este contrato.
 * - Solo rubros/index.ts conoce la lista de rubros.
 * Así, una corrección dentro de un rubro no se ejecuta en las tiendas del otro rubro.
 */

/** Módulos y funcionalidades que se encienden o apagan por tienda (tabla opcion_tienda). */
export const OPCIONES = ['sinStock', 'vehiculos', 'servicios', 'cotizaciones', 'vencimientos', 'empaques'] as const;
export type Opcion = (typeof OPCIONES)[number];
export type Manifiesto = Record<Opcion, boolean>;

/** Producto leído con `incluirFicha` (las fichas que no son del rubro llegan vacías). */
export type ProductoConFicha = Prisma.ProductoGetPayload<{ include: typeof incluirFicha }>;

/** Relaciones de ficha que se cargan al mostrar productos en buscadores. */
export const incluirFicha = {
  farmacia: { include: { laboratorio: { select: { nombre: true } } } },
  repuesto: {
    include: { marca: { select: { nombre: true } }, ubicacion: { select: { nombre: true } }, referencias: { select: { codigo: true } } },
  },
} satisfies Prisma.ProductoInclude;

/** Resultado de `ampliarBusqueda`: datos por producto (encontrados y relacionados) y relacionados de cada encontrado. */
export interface AmpliacionMostrador {
  datos: Map<number, Record<string, unknown>>;
  equivalentes: { origen: number; ids: number[] }[];
}

/** Un filtro propio del rubro en el catálogo de productos (marca, vehículo, ubicación…). */
export interface FiltroCatalogo {
  clave: string;
  titulo: string;
  /** Ícono de Font Awesome (sin "fa-"). */
  icono: string;
  /** `padre` = valor del filtro `depende` al que pertenece la opción (ej. modelo → marca del vehículo). */
  opciones: { valor: string; texto: string; padre?: string }[];
  depende?: string;
}

/** Filtros del catálogo con imágenes (Cotizaciones) que agrega el rubro. */
export interface CatalogoRubro {
  filtros(db: Prisma.TransactionClient): Promise<FiltroCatalogo[]>;
  /** Condiciones para los valores elegidos (clave → valor). Las claves que no son suyas se ignoran. */
  condiciones(elegidos: Record<string, string>): Prisma.ProductoWhereInput[];
}

/** Columnas de la ficha en la plantilla de importación (la columna "detalle" y la del fabricante). */
export interface ImportacionRubro {
  detalle: { titulo: string; nota: string; alias?: string[] };
  fabricante: {
    titulo: string;
    nota: string;
    /** Obligatorio al crear un producto. */
    obligatorio: boolean;
    /** Título de la lista desplegable (hoja oculta "Listas"). */
    lista: string;
    /** true = se compara con el catálogo y los nombres nuevos se informan como "se crearán". */
    catalogado: boolean;
  };
  /** Título y nota propios de la columna "Código" (ej. "Código de tienda"). */
  codigo?: { titulo: string; nota: string };
  /** Columnas extra de la ficha (OEM, referencias…), después de las comunes. */
  extras?: ColumnaExtra[];
  /** Nombres del catálogo de fabricantes, para la lista desplegable y la revisión. */
  fabricantes(db: Prisma.TransactionClient): Promise<{ nombre: string }[]>;
  /** Ficha actual de un producto, con los mismos datos que tiene la fila del Excel. */
  fichaActual(p: ProductoConFicha): FichaImportada;
  /** Fila de ejemplo de la plantilla vacía (claves de columna → valor). */
  ejemplo(catalogos: { tipo?: string; presentacion?: string; fabricante?: string }): Record<string, string | number>;
  /** Paso 4 de la hoja de ayuda. */
  ayudaCatalogos: string;
}

/** Datos de la ficha que vienen de una fila del Excel de importación. */
export interface FichaImportada {
  /** Columna "Nombre genérico" (Farmacia) o "Número de parte" (Repuestos). */
  detalle: string;
  /** Columna "Laboratorio" (Farmacia) o "Marca" (Repuestos). */
  fabricante: string;
  /** Columnas propias del rubro (`ImportacionRubro.extras`), por clave. Vacío = sin dato. */
  extras?: Record<string, string>;
}

/** Una columna propia del rubro en el Excel de importación y en el reporte de productos. */
export interface ColumnaExtra {
  /** Clave en `FichaImportada.extras` y en `repuesto` del producto formateado. */
  clave: string;
  titulo: string;
  /** Otros títulos que se aceptan al leer el archivo. */
  alias?: string[];
  nota: string;
  ancho: number;
  /** Largo máximo del texto. */
  maximo: number;
}

export interface Rubro {
  codigo: string;
  nombre: string;
  /** Valores iniciales de cada opción al registrar la tienda. */
  manifiesto: Manifiesto;
  /** Opciones que este rubro puede encender (las demás quedan apagadas siempre). */
  admite: readonly Opcion[];
  /** Cómo se llaman, en este rubro, el dato secundario y el fabricante del producto (columnas, Excel). */
  etiquetas: { detalle: string; fabricante: string };

  /** Condiciones extra de la búsqueda de productos por texto (se suman con OR a código y nombre). */
  filtrosBusqueda(q: string): Prisma.ProductoWhereInput[];
  /** Texto secundario con el que se ordena por relevancia (genérico, número de parte…). */
  textoRelevancia(p: ProductoConFicha): string;
  /** Lo que el buscador muestra debajo del nombre y como fabricante. */
  resumen(p: ProductoConFicha): { detalle: string; fabricante: string };

  /** Filtro del listado por fabricante (laboratorio, marca…) y sus nombres para el reporte exportado. */
  filtroFabricantes(ids: number[]): Prisma.ProductoWhereInput;
  nombresFabricantes(db: Prisma.TransactionClient, ids: number[]): Promise<{ nombre: string }[]>;

  /**
   * Opcional. Datos extra de cada resultado del buscador de venta y cotización (se agregan a la fila)
   * y productos relacionados que se muestran debajo de cada encontrado (equivalentes en Repuestos).
   */
  ampliarBusqueda?(db: Prisma.TransactionClient, encontrados: number[], q: string): Promise<AmpliacionMostrador>;

  /** Opcional. Filtros propios del catálogo con imágenes de Cotizaciones. */
  catalogo?: CatalogoRubro;

  /** Opcional. Códigos que se muestran como etiquetas en la tarjeta del catálogo (OEM, REF…). */
  codigosTarjeta?(p: ProductoConFicha): { etiqueta: string; valor: string }[];

  /**
   * Comprueba que el formulario trae la ficha del rubro y que sus catálogos existen. Lanza BadRequestException
   * (o ConflictException si un código propio ya lo usa otro producto). `idActual` = producto que se edita.
   */
  validarFicha(db: Prisma.TransactionClient, dto: ProductoDto, idActual?: number): Promise<void>;
  /** Datos anidados de la ficha para `producto.create`. */
  fichaNueva(dto: ProductoDto, opciones: Manifiesto): Pick<Prisma.ProductoUncheckedCreateInput, 'farmacia' | 'repuesto'>;
  /** Datos anidados de la ficha para `producto.update`. */
  fichaEditada(dto: ProductoDto, opciones: Manifiesto): Pick<Prisma.ProductoUncheckedUpdateInput, 'farmacia' | 'repuesto'>;
  /** Cómo se presentan y leen las columnas de la ficha en el Excel de importación. */
  importacion: ImportacionRubro;
  /** Guarda la ficha de un producto importado. `idFabricante` crea o busca el catálogo común. */
  guardarFichaImportada(
    tx: Prisma.TransactionClient,
    productoId: number,
    ficha: FichaImportada,
    idFabricante: (nombre: string) => Promise<number>,
  ): Promise<void>;

  /** Catálogos y servicios iniciales al registrar la tienda. */
  datosIniciales(tx: Prisma.TransactionClient): Promise<void>;
}
