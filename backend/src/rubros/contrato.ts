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
  repuesto: { include: { marca: { select: { nombre: true } }, ubicacion: { select: { nombre: true } } } },
} satisfies Prisma.ProductoInclude;

/** Datos de la ficha que vienen de una fila del Excel de importación. */
export interface FichaImportada {
  /** Columna "Nombre genérico" (Farmacia) o "Número de parte" (Repuestos). */
  detalle: string;
  /** Columna "Laboratorio" (Farmacia) o "Marca" (Repuestos). */
  fabricante: string;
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

  /** Comprueba que el formulario trae la ficha del rubro y que sus catálogos existen. Lanza BadRequestException si no. */
  validarFicha(db: Prisma.TransactionClient, dto: ProductoDto): Promise<void>;
  /** Datos anidados de la ficha para `producto.create`. */
  fichaNueva(dto: ProductoDto, opciones: Manifiesto): Pick<Prisma.ProductoUncheckedCreateInput, 'farmacia' | 'repuesto'>;
  /** Datos anidados de la ficha para `producto.update`. */
  fichaEditada(dto: ProductoDto, opciones: Manifiesto): Pick<Prisma.ProductoUncheckedUpdateInput, 'farmacia' | 'repuesto'>;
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
