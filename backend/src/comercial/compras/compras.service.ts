import {exigirModulo} from '../../sistema/rubros/perfil.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { NotificacionesService } from '../../sistema/notificaciones/notificaciones.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import { fechaADate } from '../../shared/utilidades/fechas.js';
import { ordenListado, paginar, type Direccion } from '../../shared/utilidades/paginacion.js';
import { asegurarCoberturaLotes, sincronizarExistencia } from '../inventario/inventario.js';
import { comprasDescuentanCaja, exigirCajaDelDia } from '../caja/control-caja.js';
import { efectivoEnCaja } from '../caja/efectivo-caja.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { urlImagen } from '../productos/producto-imagen.service.js';
import type { AnularCompraDto, BuscarProductosCompraQuery, CrearCompraDto, ExportarComprasQuery, ListadoComprasQuery, MetodoPagoCompra } from './compras.schemas.js';
import { MAXIMO_FILAS, filtro, periodoTexto, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';
import { CANDIDATOS_BUSQUEDA, compararRelevancia, filtroBusquedaProducto } from '../../shared/utilidades/busqueda-productos.js';

/** Columnas por las que se puede ordenar el listado (?orden=…&dir=asc|desc). */
const ORDEN_COMPRAS: Record<string, (d: Direccion) => Prisma.CompraOrderByWithRelationInput> = {
  id: (d) => ({ id: d }),
  fecha: (d) => ({ fecha: d }),
  proveedor: (d) => ({ proveedor: { nombre: d } }),
  documento: (d) => ({ documento: d }),
  usuario: (d) => ({ usuario: { nombre: d } }),
  productos: (d) => ({ detalles: { _count: d } }),
  total: (d) => ({ totalCentavos: d }),
};

const detalleCompra = {
  usuario: { select: { id: true, nombre: true } },
  proveedor: { select: { id: true, nombre: true } },
  anuladaPor: { select: { id: true, nombre: true } },
  detalles: {
    include: {
      producto: { select: { id: true, codigo: true, descripcion: true, presentacion: { select: { nombreCorto: true } } } },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.CompraInclude;

type CompraCompleta = Prisma.CompraGetPayload<{ include: typeof detalleCompra }>;

/**
 * Compras / ingreso de mercadería. Cada línea crea un LOTE (cantidad, costo, vencimiento)
 * y actualiza el precio de compra del producto. `producto.existencia` = suma de lotes.
 * Anular: solo el administrador; revierte los lotes de esa compra si aún tienen esas unidades.
 */
@Injectable()
export class ComprasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
    private readonly notificaciones: NotificacionesService,
  ) {}

  /**
   * Buscador de productos del formulario de compra (no requiere el permiso "productos").
   * Con proveedor, lo que ya se le compró va primero con su último costo; sin texto,
   * sugiere esos productos (primero los que tienen poco stock).
   */
  async buscarProductos({ q, proveedorId }: BuscarProductosCompraQuery) {
    const historial = proveedorId ? await this.historialProveedor(proveedorId) : new Map<number, { fecha: Date; costoCentavos: number }>();
    if (!q && !historial.size) return [];
    const productos = await this.prisma.producto.findMany({
      where: q
        ? filtroBusquedaProducto(q)
        : { activo: true, id: { in: [...historial.keys()] } },
      include: { presentacion: { select: { nombreCorto: true } }, repuesto:{include:{marca:true,ubicacion:true}}, farmacia:{include:{laboratorio:true}} },
      orderBy: { descripcion: 'asc' },
      take: CANDIDATOS_BUSQUEDA,
    });
    // Con texto: primero lo que mejor coincide (nombre, palabra, genérico); el orden se mantiene
    // al reordenar abajo por exacto / del proveedor, porque el sort es estable.
    if (q) productos.sort(compararRelevancia(q));
    const resultado = productos.map((p) => {
      const previo = historial.get(p.id);
      return {
        id: p.id,
        codigo: p.codigo,
        descripcion: p.descripcion,
        nombreGenerico: p.repuesto?[p.repuesto.parte,p.repuesto.oem,p.repuesto.ubicacion?.nombre].filter(Boolean).join(" · "):p.farmacia?.nombreGenerico??"",
        presentacion: p.presentacion.nombreCorto,
        laboratorio: p.repuesto?.marca?.nombre??p.farmacia?.laboratorio.nombre??"",
        imagen: urlImagen(p.id, p.imagenVersion),
        precio: aMonto(p.precioCentavos),
        precioCompra: aMonto(p.precioCompraCentavos),
        existencia: p.existencia,
        stockMinimo: p.stockMinimo,
        exacto: p.codigo === q,
        delProveedor: previo ? { fecha: previo.fecha.toISOString(), costo: aMonto(previo.costoCentavos) } : null,
      };
    });
    const bajo = (p: (typeof resultado)[number]) => p.existencia <= p.stockMinimo;
    resultado.sort((a, b) =>
      Number(b.exacto) - Number(a.exacto)
      || Number(!!b.delProveedor) - Number(!!a.delProveedor)
      || (q ? 0 : Number(bajo(b)) - Number(bajo(a))));
    return resultado.slice(0, 15);
  }

  /** Último costo y fecha de cada producto comprado a este proveedor (sin compras anuladas). */
  private async historialProveedor(proveedorId: number) {
    const detalles = await this.prisma.detalleCompra.findMany({
      where: { compra: { proveedorId, anulada: false } },
      select: { productoId: true, costoCentavos: true, compra: { select: { fecha: true } } },
      orderBy: { id: 'desc' },
      take: 2000,
    });
    const historial = new Map<number, { fecha: Date; costoCentavos: number }>();
    for (const d of detalles) if (!historial.has(d.productoId)) historial.set(d.productoId, { fecha: d.compra.fecha, costoCentavos: d.costoCentavos });
    return historial;
  }

  async registrar(dto: CrearCompraDto, usuario: UsuarioSesion) {
    const ids = dto.items.map((i) => i.productoId);
    const compra = await this.prisma.$transaction(async (tx) => {
      if(dto.items.some(i=>i.vencimiento))await exigirModulo(tx,'vencimientos');
      const productos = await tx.producto.findMany({ where: { id: { in: ids }, activo: true }, select: { id: true } });
      if (new Set(productos.map((p) => p.id)).size !== new Set(ids).size) {
        throw new BadRequestException('Uno de los productos ya no existe. Recarga la compra.');
      }
      if (dto.proveedorId !== null) {
        const proveedor = await tx.proveedor.findFirst({ where: { id: dto.proveedorId, activo: true } });
        if (!proveedor) throw new BadRequestException('El proveedor seleccionado no existe.');
      }
      const total = dto.items.reduce((s, i) => s + i.cantidad * i.costo, 0);
      const pago = repartirPago(dto.metodoPago, dto.pagoEfectivo, total);
      // Si Configuración lo habilita y en esta compra se marcó "Descontar de caja", el efectivo sale de la caja
      // abierta de quien registra. Con la opción deshabilitada, el switch se ignora.
      // La parte en efectivo sale del cajón y la de QR de la cuenta QR (control de referencia de la caja).
      const deCaja = dto.descontarDeCaja && total > 0 && (await comprasDescuentanCaja(tx));
      const turno = deCaja ? await tx.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null } }) : null;
      if (deCaja) {
        if (!turno) {
          throw new ConflictException({
            message: 'Abre tu caja para descontar la compra de la caja, o desmarca "Descontar de caja".',
            codigo: 'CAJA_CERRADA',
          });
        }
        await exigirCajaDelDia(tx, turno);
        const disponible = await efectivoEnCaja(tx, turno);
        if (pago.efectivo > 0 && pago.efectivo > disponible) {
          throw new ConflictException({
            message: `En tu caja hay Bs ${aMonto(disponible)} en efectivo: no alcanza para pagar Bs ${aMonto(pago.efectivo)}.`,
            codigo: 'SIN_EFECTIVO',
          });
        }
      }
      const fechaCompra = dto.fecha ? fechaADate(dto.fecha) : undefined;
      const creada = await tx.compra.create({
        data: {
          usuarioId: usuario.id,
          proveedorId: dto.proveedorId,
          documento: dto.documento,
          observacion: dto.observacion,
          totalCentavos: total,
          metodoPago: dto.metodoPago,
          pagoEfectivoCentavos: pago.efectivo,
          pagoQrCentavos: pago.qr,
          turnoId: turno?.id ?? null,
          ...(fechaCompra ? { fecha: fechaCompra } : {}),
        },
      });
      // El stock cargado sin lote (stock inicial al crear el producto, ajustes) se pasa primero a un
      // lote; si no, al recalcular la existencia con la suma de lotes se perdería ese stock.
      for (const id of new Set(ids)) await asegurarCoberturaLotes(tx, id);
      for (const item of dto.items) {
        await tx.detalleCompra.create({
          data: { compraId: creada.id, productoId: item.productoId, cantidad: item.cantidad, costoCentavos: item.costo },
        });
        const compradoIso = item.comprado ?? dto.fecha ?? null;
        // Un lote por línea: el mismo producto puede entrar varias veces con distinto vencimiento.
        await tx.lote.create({
          data: {
            productoId: item.productoId,
            compraId: creada.id,
            numero: item.numero,
            vencimiento: item.vencimiento ? fechaADate(item.vencimiento) : null,
            fabricado: item.fabricado ? fechaADate(item.fabricado) : null,
            comprado: compradoIso ? fechaADate(compradoIso) : null,
            cantidadInicial: item.cantidad,
            existencia: item.cantidad,
            costoCentavos: item.costo,
          },
        });
        await tx.producto.update({
          where: { id: item.productoId },
          data: {
            precioCompraCentavos: item.costo,
            ...(item.precioVenta !== null ? { precioCentavos: item.precioVenta } : {}),
          },
        });
      }
      await sincronizarExistencia(tx, ids);
      return tx.compra.findUniqueOrThrow({ where: { id: creada.id }, include: detalleCompra });
    });
    this.eventos.emitir('productos:actualizados', { ids, motivo: 'compra' });
    // Una compra cargada por un vendedor (de emergencia) se avisa al administrador.
    if (!usuario.esAdmin) {
      void this.notificaciones.sistema({
        categoria: 'compra',
        titulo: `${usuario.nombre} registró una compra (Bs ${aMonto(compra.totalCentavos)})`,
        mensaje: `Compra N° ${String(compra.id).padStart(5, '0')} con ${compra.detalles.length} producto(s). Revisa costos y precios.`,
        enlace: '/compras',
        permiso: 'configuracion',
        creadoPor: usuario,
      });
    }
    return formatear(compra);
  }

  /** Condiciones del listado (las mismas para la pantalla y para exportar). */
  private filtroListado(query: Omit<ListadoComprasQuery, 'pagina' | 'porPagina'>): Prisma.CompraWhereInput {
    const where: Prisma.CompraWhereInput = {};
    if (query.estado === 'validas') where.anulada = false;
    if (query.estado === 'anuladas') where.anulada = true;
    if (query.proveedorIds.length) where.proveedorId = { in: query.proveedorIds };
    if (query.usuarioIds.length) where.usuarioId = { in: query.usuarioIds };
    if (query.q) {
      const id = Number(query.q.replace(/^#/, ''));
      where.OR = [
        { proveedor: { nombre: { contains: query.q } } },
        { documento: { contains: query.q } },
        { detalles: { some: { producto: { descripcion: { contains: query.q } } } } },
        ...(Number.isInteger(id) && id > 0 ? [{ id }] : []),
      ];
    }
    if (query.desde || query.hasta) {
      where.fecha = {
        ...(query.desde ? { gte: inicioDelDia(query.desde) } : {}),
        ...(query.hasta ? { lt: inicioDelDia(query.hasta, 1) } : {}),
      };
    }
    return where;
  }

  /** Usuarios para el filtro "Usuario" (quién registró la compra). */
  usuarios() {
    return this.prisma.usuario.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } });
  }

  /** Compras con los filtros, listas para PDF o Excel. */
  async exportar(query: ExportarComprasQuery): Promise<Exportable> {
    const where = this.filtroListado(query);
    const [compras, suma, proveedores, usuarios] = await Promise.all([
      this.prisma.compra.findMany({
        where,
        include: { usuario: { select: { nombre: true } }, proveedor: { select: { nombre: true } }, _count: { select: { detalles: true } } },
        orderBy: ordenListado(query, ORDEN_COMPRAS, [{ id: 'desc' }]),
        take: MAXIMO_FILAS + 1,
      }),
      this.prisma.compra.aggregate({ where: { AND: [where, { anulada: false }] }, _sum: { totalCentavos: true }, _count: true }),
      query.proveedorIds.length ? this.prisma.proveedor.findMany({ where: { id: { in: query.proveedorIds } }, select: { nombre: true }, orderBy: { nombre: 'asc' } }) : [],
      query.usuarioIds.length ? this.prisma.usuario.findMany({ where: { id: { in: query.usuarioIds } }, select: { nombre: true }, orderBy: { nombre: 'asc' } }) : [],
    ]);
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Estado', { todas: null, validas: 'Válidas', anuladas: 'Anuladas' }[query.estado]);
    filtro(filtros, proveedores.length > 1 ? 'Proveedores' : 'Proveedor', proveedores.map((p) => p.nombre).join(', '));
    filtro(filtros, usuarios.length > 1 ? 'Usuarios' : 'Usuario', usuarios.map((u) => u.nombre).join(', '));
    filtro(filtros, 'Período', periodoTexto(query.desde, query.hasta));
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    const lista = compras.slice(0, MAXIMO_FILAS);
    const totalBs = (suma._sum.totalCentavos ?? 0) / 100;
    return {
      titulo: 'Compras',
      archivo: 'compras',
      filtros,
      resumen: [
        { etiqueta: 'Total comprado', valor: `Bs ${totalBs.toFixed(2)}` },
        { etiqueta: 'Compras válidas', valor: String(suma._count) },
        { etiqueta: 'Anuladas', valor: String(lista.filter((c) => c.anulada).length) },
      ],
      columnas: [
        { titulo: 'N°', ancho: 8, tipo: 'entero' },
        { titulo: 'Fecha', ancho: 16, tipo: 'fechaHora' },
        { titulo: 'Proveedor', ancho: 26 },
        { titulo: 'Documento', ancho: 14 },
        { titulo: 'Registró', ancho: 18 },
        { titulo: 'Productos', ancho: 9, tipo: 'entero' },
        { titulo: 'Total (Bs)', ancho: 12, tipo: 'dinero' },
        { titulo: 'Pago', ancho: 12 },
        { titulo: 'Estado', ancho: 10 },
      ],
      filas: lista.map((c) => [c.id, c.fecha, c.proveedor?.nombre ?? '—', c.documento || '—', c.usuario.nombre, c._count.detalles, c.totalCentavos / 100, NOMBRE_PAGO[c.metodoPago as MetodoPagoCompra] ?? c.metodoPago, c.anulada ? 'Anulada' : 'Válida']),
      pie: [null, null, null, null, null, 'Total', totalBs, null, null],
      resaltar: (f) => (f[8] === 'Anulada' ? 'gris' : undefined),
      recortado: compras.length > MAXIMO_FILAS,
    };
  }

  async listar(query: ListadoComprasQuery) {
    const where = this.filtroListado(query);
    const [compras, total, suma] = await this.prisma.$transaction([
      this.prisma.compra.findMany({
        where,
        include: { usuario: { select: { nombre: true } }, proveedor: { select: { nombre: true } }, _count: { select: { detalles: true } } },
        orderBy: ordenListado(query, ORDEN_COMPRAS, [{ id: 'desc' }]),
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.compra.count({ where }),
      this.prisma.compra.aggregate({ where: { AND: [where, { anulada: false }] }, _sum: { totalCentavos: true } }),
    ]);
    const datos = compras.map((c) => ({
      id: c.id,
      fecha: c.fecha.toISOString(),
      proveedor: c.proveedor?.nombre ?? '',
      documento: c.documento,
      observacion: c.observacion,
      // true = registrado desde el modal "Ingreso de stock" (sin factura típica)
      ingresoStock: c.observacion.startsWith('Ingreso de stock'),
      usuario: c.usuario.nombre,
      productos: c._count.detalles,
      total: aMonto(c.totalCentavos),
      pago: datosPago(c),
      anulada: c.anulada,
    }));
    return { ...paginar(datos, total, query), totalComprado: aMonto(suma._sum.totalCentavos ?? 0) };
  }

  async obtener(id: number) {
    const compra = await this.prisma.compra.findUnique({ where: { id }, include: detalleCompra });
    if (!compra) throw new NotFoundException('Compra no encontrada');
    return formatear(compra);
  }

  async anular(id: number, dto: AnularCompraDto, usuario: UsuarioSesion) {
    if (!usuario.esAdmin) throw new ForbiddenException('Solo el administrador puede anular compras.');
    const compra = await this.prisma.$transaction(async (tx) => {
      const actual = await tx.compra.findUnique({ where: { id }, include: { detalles: true } });
      if (!actual) throw new NotFoundException('Compra no encontrada');
      if (actual.anulada) throw new ConflictException('Esta compra ya fue anulada.');
      const lotes = await tx.lote.findMany({ where: { compraId: id, activo: true } });
      if (lotes.length) {
        for (const lote of lotes) {
          if (lote.existencia < lote.cantidadInicial) {
            throw new ConflictException(
              'Ya se vendió parte del stock de esta compra, no se puede anular. Corrige el stock con un ajuste.',
            );
          }
          await tx.lote.update({ where: { id: lote.id }, data: { existencia: 0, activo: false } });
        }
      } else {
        // Compras anteriores a lotes: se revierte contra el stock del producto.
        for (const linea of actual.detalles) {
          const { count } = await tx.producto.updateMany({
            where: { id: linea.productoId, existencia: { gte: linea.cantidad } },
            data: { existencia: { decrement: linea.cantidad } },
          });
          if (count === 0) {
            throw new ConflictException(
              'Ya no queda stock suficiente de un producto de esta compra, no se puede anular. Corrige el stock con un ajuste.',
            );
          }
        }
      }
      const idsProducto = [...new Set(actual.detalles.map((l) => l.productoId))];
      if (lotes.length) await sincronizarExistencia(tx, idsProducto);
      await tx.compra.update({
        where: { id },
        data: { anulada: true, anuladaEn: new Date(), anuladaPorId: usuario.id, motivoAnulacion: `${dto.tipo}: ${dto.descripcion}` },
      });
      return tx.compra.findUniqueOrThrow({ where: { id }, include: detalleCompra });
    });
    this.eventos.emitir('productos:actualizados', { ids: compra.detalles.map((l) => l.productoId), motivo: 'compra' });
    void this.notificaciones.sistema({
      categoria: 'compra',
      titulo: `Compra N° ${String(compra.id).padStart(5, '0')} anulada (Bs ${aMonto(compra.totalCentavos)})`,
      mensaje: `${usuario.nombre}: ${compra.motivoAnulacion ?? ''}`,
      enlace: '/compras',
      permiso: 'compras',
      creadoPor: usuario,
    });
    return formatear(compra);
  }
}

function formatear(c: CompraCompleta) {
  return {
    id: c.id,
    fecha: c.fecha.toISOString(),
    proveedor: c.proveedor,
    documento: c.documento,
    observacion: c.observacion,
    usuario: c.usuario,
    total: aMonto(c.totalCentavos),
    pago: datosPago(c),
    anulacion:
      c.anulada && c.anuladaEn ? { fecha: c.anuladaEn.toISOString(), motivo: c.motivoAnulacion ?? '', usuario: c.anuladaPor } : null,
    items: c.detalles.map((l) => ({
      id: l.id,
      producto: { id: l.producto.id, codigo: l.producto.codigo, descripcion: l.producto.descripcion, presentacion: l.producto.presentacion.nombreCorto },
      cantidad: l.cantidad,
      costo: aMonto(l.costoCentavos),
      subtotal: aMonto(l.costoCentavos * l.cantidad),
    })),
  };
}

const NOMBRE_PAGO: Record<MetodoPagoCompra, string> = { efectivo: 'Efectivo', qr: 'QR', mixto: 'Mixto' };

/**
 * Cuánto de la compra se pagó en efectivo y cuánto por QR. En mixto, el efectivo debe ser
 * mayor a 0 y menor al total (si no, no es mixto).
 */
function repartirPago(metodo: MetodoPagoCompra, efectivoMixto: number | undefined, total: number) {
  if (metodo === 'efectivo') return { efectivo: total, qr: 0 };
  if (metodo === 'qr') return { efectivo: 0, qr: total };
  if (efectivoMixto === undefined || efectivoMixto <= 0 || efectivoMixto >= total) {
    throw new BadRequestException(`En pago mixto, la parte en efectivo debe ser mayor a 0 y menor al total (Bs ${aMonto(total)}).`);
  }
  return { efectivo: efectivoMixto, qr: total - efectivoMixto };
}

/** Forma de pago para mostrar. deCaja = se pagó desde una caja (efectivo del cajón y/o cuenta QR; sale en su arqueo). */
function datosPago(c: { metodoPago: string; pagoEfectivoCentavos: number; pagoQrCentavos: number; turnoId: number | null }) {
  return {
    metodo: c.metodoPago as MetodoPagoCompra,
    efectivo: aMonto(c.pagoEfectivoCentavos),
    qr: aMonto(c.pagoQrCentavos),
    deCaja: c.turnoId !== null,
  };
}

function inicioDelDia(fecha: string, sumarDias = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + sumarDias);
}
