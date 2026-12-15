import { rubroActivo } from '../../sistema/rubros/perfil.js';
import { filtroTextoProducto } from './busqueda.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import { ordenListado, paginar, type Direccion } from '../../shared/utilidades/paginacion.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import type {
  AjusteDto,
  VistaAjusteQuery,
  CrearProductoDto,
  ExportarProductosQuery,
  ListadoProductosQuery,
  ProductoDto,
} from './productos.schemas.js';
import { MAXIMO_FILAS, filtro, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';
import { urlImagen } from './producto-imagen.service.js';
import {
  ajustarLotes,
  estadoLote,
  fechaCorta,
  loteConStock,
  ordenLotes,
  referenciaVencimiento,
  type EstadoLote,
} from '../inventario/inventario.js';
import { ConfiguracionService } from '../../sistema/configuracion/configuracion.service.js';
import { fechaADate, hoyLocal } from '../../shared/utilidades/fechas.js';

/** Lote que cambia con un ajuste (para mostrarlo antes de guardar). */
export interface LoteAjustado {
  id: number;
  numero: string;
  vencimiento: string | null;
  vencido: boolean;
  antes: number;
  despues: number;
}

export interface VistaAjuste {
  existenciaFinal: number;
  /** Motivo por el que no se puede guardar (ej: restar más de lo que hay); null si se puede. */
  error: string | null;
  lotes: LoteAjustado[];
}

/** Se lanza para deshacer la transacción de la vista previa llevándose el resultado. */
class Simulacion extends Error {
  constructor(readonly resultado: VistaAjuste) {
    super('simulacion');
  }
}

/** Columnas por las que se puede ordenar el listado (?orden=…&dir=asc|desc). */
const ORDEN_PRODUCTOS: Record<string, (d: Direccion) => Prisma.ProductoOrderByWithRelationInput> = {
  codigo: (d) => ({ codigo: d }),
  descripcion: (d) => ({ descripcion: d }),
  tipo: (d) => ({ tipo: { nombre: d } }),
  presentacion: (d) => ({ presentacion: { nombreCorto: d } }),
  precio: (d) => ({ precioCentavos: d }),
  stock: (d) => ({ existencia: d }),
  vence: (d) => ({ proximoVencimiento: { sort: d, nulls: 'last' } }),
};

const incluir = {
  repuesto: { include: { marca: true, ubicacion: true, referencias: true, aplicaciones: true } },
  tipo: { select: { id: true, nombre: true } },
  presentacion: { select: { id: true, nombre: true, nombreCorto: true } },
  farmacia: { include: { laboratorio: { select: { id: true, nombre: true } } } },
  // Cuántos lotes tienen stock (para el "+2 lotes" de la columna Vence)
  _count: { select: { lotes: { where: loteConStock } } },
} satisfies Prisma.ProductoInclude;

/** Fechas de vencimiento: hoy y hasta cuándo se considera "por vencer" (días de Configuración). */
type ReferenciaVencimiento = ReturnType<typeof referenciaVencimiento>;

type ProductoConRelaciones = Prisma.ProductoGetPayload<{ include: typeof incluir }>;

@Injectable()
export class ProductosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
    private readonly configuracion: ConfiguracionService,
  ) {}

  private async referencia(): Promise<ReferenciaVencimiento> {
    return referenciaVencimiento(await this.configuracion.diasPorVencer());
  }

  private async filtroListado(query: Omit<ListadoProductosQuery, 'pagina' | 'porPagina'>): Promise<Prisma.ProductoWhereInput> {
    const minimo = this.prisma.producto.fields.stockMinimo;
    const condiciones: Prisma.ProductoWhereInput[] = [{ activo: true }];
    const { rubro } = await rubroActivo(this.prisma);
    if (query.q) condiciones.push(filtroTextoProducto(query.q, rubro));
    if (query.alerta) condiciones.push(filtroStock(query.alerta, minimo));
    if (query.stock === 'con_stock') condiciones.push({ existencia: { gt: 0 } });
    else if (query.stock) condiciones.push(filtroStock(query.stock, minimo));
    if (query.tipoIds.length) condiciones.push({ tipoId: { in: query.tipoIds } });
    if (query.presentacionIds.length) condiciones.push({ presentacionId: { in: query.presentacionIds } });
    // laboratorioIds: ids del catálogo de fabricantes del rubro (laboratorios, marcas…).
    if (query.laboratorioIds.length) condiciones.push(rubro.filtroFabricantes(query.laboratorioIds));
    return { AND: condiciones };
  }

  async exportar(query: ExportarProductosQuery): Promise<Exportable> {
    const where = await this.filtroListado(query);
    const ref = await this.referencia();
    const { rubro } = await rubroActivo(this.prisma);
    const nombres = { select: { nombre: true }, orderBy: { nombre: 'asc' } } as const;
    const [productos, tipos, presentaciones, laboratorios] = await Promise.all([
      this.prisma.producto.findMany({
        where,
        include: incluir,
        orderBy: ordenListado(query, ORDEN_PRODUCTOS, [{ descripcion: 'asc' }]),
        take: MAXIMO_FILAS + 1,
      }),
      query.tipoIds.length ? this.prisma.tipo.findMany({ where: { id: { in: query.tipoIds } }, ...nombres }) : [],
      query.presentacionIds.length
        ? this.prisma.presentacion.findMany({ where: { id: { in: query.presentacionIds } }, ...nombres })
        : [],
      query.laboratorioIds.length ? rubro.nombresFabricantes(this.prisma, query.laboratorioIds) : [],
    ]);
    const { etiquetas } = rubro;
    const ALERTA = { agotados: 'Agotados', stock_bajo: 'Stock bajo' } as const;
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Alerta', query.alerta ? ALERTA[query.alerta] : null);
    filtro(filtros, 'Stock', query.stock ? { ...ALERTA, con_stock: 'Con stock' }[query.stock] : null);
    const unidos = (registros: { nombre: string }[]) => registros.map((r) => r.nombre).join(', ');
    filtro(filtros, tipos.length > 1 ? 'Tipos' : 'Tipo', unidos(tipos));
    filtro(filtros, presentaciones.length > 1 ? 'Presentaciones' : 'Presentación', unidos(presentaciones));
    filtro(filtros, etiquetas.fabricante, unidos(laboratorios));
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    const lista = productos.slice(0, MAXIMO_FILAS).map((p) => formatear(p, ref));
    // Columnas propias del rubro (OEM, referencias, medidas…), las mismas del Excel de importación.
    // En el PDF solo van las cortas: los textos largos (referencias, descripción) no caben en la hoja.
    const extras = (rubro.importacion.extras ?? []).filter((e) => query.formato === 'excel' || e.ancho < 28);
    const valorExtra = (p: (typeof lista)[number], clave: string) => String((p.repuesto as Record<string, unknown> | undefined)?.[clave] ?? '');
    const estado = (p: (typeof lista)[number]) =>
      p.existencia <= 0 ? 'Agotado' : p.existencia <= p.stockMinimo ? 'Stock bajo' : 'OK';
    return {
      titulo: 'Catálogo de productos',
      archivo: 'productos',
      horizontal: true,
      filtros,
      columnas: [
        { titulo: rubro.importacion.codigo?.titulo ?? 'Código', ancho: 15 },
        { titulo: 'Producto', ancho: 30 },
        { titulo: etiquetas.detalle, ancho: 18 },
        { titulo: 'Tipo', ancho: 16 },
        { titulo: 'Presentación', ancho: 13 },
        { titulo: etiquetas.fabricante, ancho: 16 },
        ...extras.map((e) => ({ titulo: e.titulo, ancho: Math.min(e.ancho, 30) })),
        { titulo: 'Compra (Bs)', ancho: 11, tipo: 'dinero' },
        { titulo: 'Venta (Bs)', ancho: 11, tipo: 'dinero' },
        { titulo: 'Stock (unid.)', ancho: 11, tipo: 'entero' },
        { titulo: 'Mínimo', ancho: 8, tipo: 'entero' },
        { titulo: 'Estado', ancho: 11 },
        { titulo: 'Vence', ancho: 12 },
      ],
      filas: lista.map((p) => [
        p.codigo,
        p.descripcion,
        p.repuesto?.parte ?? p.nombreGenerico,
        p.tipo.nombre,
        p.presentacion.nombreCorto || p.presentacion.nombre,
        p.laboratorio?.nombre ?? p.repuesto?.marca ?? '',
        ...extras.map((e) => valorExtra(p, e.clave)),
        p.precioCompraCentavos / 100,
        p.precioCentavos / 100,
        p.existencia,
        p.stockMinimo,
        estado(p),
        p.vence
          ? `${p.vence.fecha.slice(8, 10)}/${p.vence.fecha.slice(5, 7)}/${p.vence.fecha.slice(0, 4)}${p.vence.estado === 'vencido' ? ' (vencido)' : ''}`
          : '',
      ]),
      resaltar: (f) => (f[10 + extras.length] === 'Agotado' ? 'rojo' : undefined),
      recortado: productos.length > MAXIMO_FILAS,
    };
  }

  async listar(query: ListadoProductosQuery) {
    const where = await this.filtroListado(query);
    const ref = await this.referencia();
    const [productos, total] = await this.prisma.$transaction([
      this.prisma.producto.findMany({
        where,
        include: incluir,
        orderBy: ordenListado(query, ORDEN_PRODUCTOS, [{ id: 'desc' }]),
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.producto.count({ where }),
    ]);
    return paginar(
      productos.map((p) => formatear(p, ref)),
      total,
      query,
    );
  }

  async resumen() {
    const minimo = this.prisma.producto.fields.stockMinimo;
    const [total, agotados, stockBajo] = await Promise.all([
      this.prisma.producto.count({ where: { activo: true } }),
      this.prisma.producto.count({ where: { activo: true, ...filtroStock('agotados', minimo) } }),
      this.prisma.producto.count({ where: { activo: true, ...filtroStock('stock_bajo', minimo) } }),
    ]);
    return { total, agotados, stockBajo };
  }

  async obtener(id: number) {
    const producto = await this.prisma.producto.findFirst({ where: { id, activo: true }, include: incluir });
    if (!producto) throw new NotFoundException('Producto no encontrado');
    return formatear(producto, await this.referencia());
  }

  /** Lotes con stock del producto (primero el que vence antes), para la ficha "Ver". */
  async lotes(productoId: number) {
    const producto = await this.prisma.producto.findFirst({ where: { id: productoId, activo: true }, select: { id: true } });
    if (!producto) throw new NotFoundException('Producto no encontrado');
    const dias = await this.configuracion.diasPorVencer();
    const ref = referenciaVencimiento(dias);
    const lotes = await this.prisma.lote.findMany({
      where: { productoId, ...loteConStock },
      orderBy: ordenLotes,
      include: { compra: { select: { id: true, documento: true, proveedor: { select: { nombre: true } } } } },
    });
    return {
      diasPorVencer: dias,
      lotes: lotes.map((l) => ({
        id: l.id,
        numero: l.numero,
        vencimiento: fechaCorta(l.vencimiento),
        fabricado: fechaCorta(l.fabricado),
        comprado: fechaCorta(l.comprado ?? l.creadoEn),
        estado: estadoLote(l.vencimiento, ref),
        cantidadInicial: l.cantidadInicial,
        existencia: l.existencia,
        costo: aMonto(l.costoCentavos),
        compra: l.compra
          ? { id: l.compra.id, documento: l.compra.documento, proveedor: l.compra.proveedor?.nombre ?? '' }
          : null,
      })),
    };
  }

  async crear(dto: CrearProductoDto) {
    const { rubro, opciones } = await rubroActivo(this.prisma);
    await rubro.validarFicha(this.prisma, dto);
    await this.validarReferencias(dto);
    await this.validarCodigo(dto.codigo);
    const { id } = await this.prisma.producto.create({
      data: { ...aDatos(dto), ...rubro.fichaNueva(dto, opciones) },
      select: { id: true },
    });
    this.eventos.emitir('productos:actualizados', { ids: [id], motivo: 'edicion' });
    return this.obtener(id);
  }

  async editar(id: number, dto: ProductoDto) {
    await this.obtener(id);
    const { rubro, opciones } = await rubroActivo(this.prisma);
    await rubro.validarFicha(this.prisma, dto, id);
    await this.validarReferencias(dto);
    await this.validarCodigo(dto.codigo, id);
    await this.prisma.producto.update({
      where: { id },
      data: { ...aDatos(dto), ...rubro.fichaEditada(dto, opciones) },
    });
    this.eventos.emitir('productos:actualizados', { ids: [id], motivo: 'edicion' });
    return this.obtener(id);
  }

  async desactivar(id: number) {
    const producto = await this.obtener(id);
    if (producto.existencia > 0) {
      throw new ConflictException(
        `"${producto.descripcion}" todavía tiene ${producto.existencia} unidades en stock. Ajusta el stock a 0 (con el motivo) antes de eliminarlo.`,
      );
    }
    await this.prisma.producto.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    this.eventos.emitir('productos:actualizados', { ids: [id], motivo: 'edicion' });
    return { ok: true };
  }

  /**
   * Corrección por conteo físico (rotura, vencidos, diferencia al contar…), con registro de quién y por qué.
   * Se aplica sobre los lotes (ver ajustarLotes), así la existencia y los lotes siempre coinciden.
   */
  async ajustar(productoId: number, dto: AjusteDto, usuario: UsuarioSesion) {
    await this.prisma.$transaction(async (tx) => {
      const producto = await tx.producto.findFirst({ where: { id: productoId, activo: true } });
      if (!producto) throw new NotFoundException('Producto no encontrado');
      try {
        await ajustarLotes(tx, productoId, dto.cantidad);
      } catch (e) {
        throw new BadRequestException(e instanceof Error ? e.message : 'No se pudo ajustar el stock.');
      }
      await tx.ajusteInventario.create({
        data: { productoId, usuarioId: usuario.id, cantidad: dto.cantidad, motivo: dto.motivo },
      });
    });
    this.eventos.emitir('productos:actualizados', { ids: [productoId], motivo: 'edicion' });
    return this.obtener(productoId);
  }

  /**
   * Muestra qué lotes cambiarían con el ajuste SIN guardarlo: corre el mismo ajustarLotes dentro de una
   * transacción y la deshace al final. Así la vista previa siempre coincide con lo que hará "Guardar".
   */
  async vistaPreviaAjuste(productoId: number, { cantidad }: VistaAjusteQuery): Promise<VistaAjuste> {
    const leerLotes = (tx: Prisma.TransactionClient) =>
      tx.lote.findMany({
        where: { productoId, activo: true },
        orderBy: ordenLotes,
        select: { id: true, numero: true, vencimiento: true, existencia: true },
      });
    try {
      await this.prisma.$transaction(async (tx) => {
        const producto = await tx.producto.findFirst({
          where: { id: productoId, activo: true },
          select: { existencia: true },
        });
        if (!producto) throw new NotFoundException('Producto no encontrado');
        const antes = new Map((await leerLotes(tx)).map((l) => [l.id, l.existencia]));
        let error: string | null = null;
        let existenciaFinal = producto.existencia;
        if (cantidad !== 0) {
          try {
            existenciaFinal = await ajustarLotes(tx, productoId, cantidad);
          } catch (e) {
            error = e instanceof Error ? e.message : 'No se pudo calcular el ajuste.';
          }
        }
        const hoy = fechaADate(hoyLocal());
        const lotes = error
          ? []
          : (await leerLotes(tx))
              .map((l) => ({
                id: l.id,
                numero: l.numero,
                vencimiento: fechaCorta(l.vencimiento),
                vencido: l.vencimiento !== null && l.vencimiento < hoy,
                antes: antes.get(l.id) ?? 0,
                despues: l.existencia,
              }))
              .filter((l) => l.antes !== l.despues);
        throw new Simulacion({ existenciaFinal: error ? producto.existencia : existenciaFinal, error, lotes });
      });
    } catch (e) {
      if (e instanceof Simulacion) return e.resultado;
      throw e;
    }
    throw new Error('La vista previa no devolvió resultado');
  }

  /**
   * Siguiente código correlativo para un producto nuevo: el mayor código numérico corto (hasta 6 cifras,
   * para no tomar códigos de barras) + 1, con ceros a la izquierda hasta 4 cifras (0001, 0002…).
   */
  async siguienteCodigo() {
    const filas = await this.prisma.$queryRaw<{ n: bigint | number | null }[]>`
      SELECT MAX(CAST(codigo AS INTEGER)) AS n FROM producto
      WHERE length(codigo) BETWEEN 1 AND 6 AND codigo NOT GLOB '*[^0-9]*'`;
    let n = Number(filas[0]?.n ?? 0) + 1;
    // Por si el siguiente ya está tomado con otro formato (ej. "12" y "0012").
    while (await this.prisma.producto.findUnique({ where: { codigo: String(n).padStart(4, '0') }, select: { id: true } })) n++;
    return { codigo: String(n).padStart(4, '0') };
  }

  private async validarCodigo(codigo: string, idActual?: number) {
    const existente = await this.prisma.producto.findUnique({ where: { codigo } });
    if (!existente || existente.id === idActual) return;
    throw new ConflictException(existente.activo ? 'El código ya existe' : 'El código pertenece a un producto desactivado');
  }

  /** Catálogos comunes. Los del rubro (ej. laboratorio) los valida rubro.validarFicha. */
  private async validarReferencias(dto: ProductoDto) {
    const [tipo, presentacion] = await Promise.all([
      this.prisma.tipo.findFirst({ where: { id: dto.tipoId, activo: true } }),
      this.prisma.presentacion.findFirst({ where: { id: dto.presentacionId, activo: true } }),
    ]);
    if (!tipo) throw new BadRequestException('El tipo seleccionado no existe');
    if (!presentacion) throw new BadRequestException('La presentación seleccionada no existe');
  }
}

function filtroStock(
  alerta: 'agotados' | 'stock_bajo',
  stockMinimo: Prisma.IntFieldRefInput<'Producto'>,
): Prisma.ProductoWhereInput {
  if (alerta === 'agotados') return { existencia: { lte: 0 } };
  return { existencia: { gt: 0, lte: stockMinimo } };
}

function aDatos(dto: ProductoDto) {
  const vendeTira = dto.unidadesPorTira > 1 && dto.precioTira !== null;
  return {
    codigo: dto.codigo,
    descripcion: dto.descripcion,

    precioCentavos: dto.precio,
    precioCompraCentavos: dto.precioCompra,
    stockMinimo: dto.stockMinimo,
    unidadesPorTira: vendeTira ? dto.unidadesPorTira : 0,
    precioTiraCentavos: vendeTira ? dto.precioTira : null,
    empaque: dto.empaque,
    tipoId: dto.tipoId,
    presentacionId: dto.presentacionId,
  };
}

function formatear(p: ProductoConRelaciones, ref: ReferenciaVencimiento) {
  const vence: { fecha: string; estado: EstadoLote } | null = p.proximoVencimiento
    ? { fecha: fechaCorta(p.proximoVencimiento)!, estado: estadoLote(p.proximoVencimiento, ref) }
    : null;
  return {
    id: p.id,
    codigo: p.codigo,
    descripcion: p.descripcion,
    repuesto: p.repuesto
      ? {
          marca: p.repuesto.marca?.nombre ?? '',
          ubicacion: p.repuesto.ubicacion?.nombre ?? '',
          parte: p.repuesto.parte,
          oem: p.repuesto.oem,
          procedencia: p.repuesto.procedencia,
          medidas: p.repuesto.medidas,
          articulo: p.repuesto.articulo,
          referencias: p.repuesto.referencias.map((x) => x.codigo).join(', '),
          aplicaciones: p.repuesto.aplicaciones.map((x) => x.vehiculo).join(', '),
        }
      : undefined,
    nombreGenerico: p.farmacia?.nombreGenerico ?? '',
    precio: aMonto(p.precioCentavos),
    precioCentavos: p.precioCentavos,
    precioCompra: aMonto(p.precioCompraCentavos),
    precioCompraCentavos: p.precioCompraCentavos,
    existencia: p.existencia,
    stockMinimo: p.stockMinimo,
    unidadesPorTira: p.unidadesPorTira,
    precioTira: p.precioTiraCentavos === null ? null : aMonto(p.precioTiraCentavos),
    precioTiraCentavos: p.precioTiraCentavos,
    empaque: p.empaque,
    tipo: p.tipo,
    presentacion: p.presentacion,
    laboratorio: p.farmacia?.laboratorio ?? null,
    imagen: urlImagen(p.id, p.imagenVersion),
    /** Vencimiento más próximo entre los lotes con stock; null = ninguno controla vencimiento. */
    vence,
    lotesConStock: p._count.lotes,
  };
}
