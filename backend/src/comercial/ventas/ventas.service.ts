import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { fichaCatalogo, filtrosCatalogo, paginaCatalogo } from '../cotizaciones/catalogo.js';
import type { CatalogoQuery } from '../cotizaciones/cotizaciones.types.js';
import { exigirModulo, rubroActivo } from '../../sistema/rubros/perfil.js';
import { incluirFicha } from '../../rubros/index.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { NotificacionesService } from '../../sistema/notificaciones/notificaciones.service.js';
import { urlImagen } from '../productos/producto-imagen.service.js';
import { nombreEmpaque } from '../productos/empaques.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import { ordenListado, paginar, type Direccion } from '../../shared/utilidades/paginacion.js';
import { descontarFefo, sincronizarExistencia } from '../inventario/inventario.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import type { ClienteDto } from '../clientes/clientes.schemas.js';
import type { AnularVentaDto, BuscarQuery, CrearVentaDto, ExportarVentasQuery, ListadoVentasQuery } from './ventas.schemas.js';
import { exigirCajaDelDia } from '../caja/control-caja.js';
import { MAXIMO_FILAS, filtro, periodoTexto, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';
import { CANDIDATOS_BUSQUEDA, compararRelevancia, filtroBusquedaProducto } from '../productos/busqueda.js';

/** Columnas por las que se puede ordenar el listado (?orden=…&dir=asc|desc). */
const ORDEN_VENTAS: Record<string, (d: Direccion) => Prisma.VentaOrderByWithRelationInput> = {
  id: (d) => ({ id: d }),
  fecha: (d) => ({ fecha: d }),
  cliente: (d) => ({ cliente: { nombre: d } }),
  usuario: (d) => ({ usuario: { nombre: d } }),
  productos: (d) => ({ detalles: { _count: d } }),
  total: (d) => ({ totalCentavos: d }),
};

const detalleVenta = {
  cliente: { select: { id: true, nombre: true } },
  usuario: { select: { id: true, nombre: true } },
  anuladaPor: { select: { id: true, nombre: true } },
  detalles: {
    include: {
      producto: { select: { id: true, codigo: true } },
      servicio: { select: { id: true } },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.VentaInclude;

export type VentaCompleta = Prisma.VentaGetPayload<{ include: typeof detalleVenta }>;

@Injectable()
export class VentasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
    private readonly notificaciones: NotificacionesService,
  ) {}

  /** Buscador de la caja: productos por código o nombre, con precio de unidad y de empaque. */
  // Catálogo con imágenes de la caja: el mismo de Cotizaciones, con el permiso de vender.
  filtrosCatalogo() {
    return filtrosCatalogo(this.prisma);
  }
  fichaCatalogo(id: number) {
    return fichaCatalogo(this.prisma, id);
  }
  catalogo(q: CatalogoQuery) {
    return paginaCatalogo(this.prisma, q);
  }

  async buscarProductos({ q }: BuscarQuery) {
    if (!q) return [];
    const { rubro } = await rubroActivo(this.prisma);
    // Se traen varios candidatos y se ordenan por relevancia: así un producto que solo coincide
    // por su nombre genérico (o con minúscula) no queda fuera por el orden alfabético.
    const candidatos = await this.prisma.producto.findMany({
      where: filtroBusquedaProducto(q, rubro),
      include: { presentacion: { select: { nombreCorto: true } }, ...incluirFicha },
      take: CANDIDATOS_BUSQUEDA,
    });
    const encontrados = candidatos.sort(compararRelevancia(q, rubro)).slice(0, 15);
    encontrados.sort((a, b) => Number(b.codigo === q) - Number(a.codigo === q));

    // El rubro puede agregar datos a cada fila y productos relacionados (equivalentes en Repuestos),
    // que se muestran debajo del producto encontrado.
    const ampliacion = rubro.ampliarBusqueda ? await rubro.ampliarBusqueda(this.prisma, encontrados.map((p) => p.id), q) : null;
    const idsRelacionados = [...new Set(ampliacion?.equivalentes.flatMap((e) => e.ids) ?? [])];
    const relacionados = idsRelacionados.length
      ? await this.prisma.producto.findMany({
          where: { id: { in: idsRelacionados }, activo: true },
          include: { presentacion: { select: { nombreCorto: true } }, ...incluirFicha },
        })
      : [];
    const porId = new Map(relacionados.map((p) => [p.id, p]));

    const fila = (p: (typeof encontrados)[number], equivalenteDe: string | null) => ({
      id: p.id,
      codigo: p.codigo,
      descripcion: p.descripcion,
      nombreGenerico: rubro.resumen(p).detalle,
      presentacion: p.presentacion.nombreCorto,
      laboratorio: rubro.resumen(p).fabricante,
      precio: aMonto(p.precioCentavos),
      precioCentavos: p.precioCentavos,
      unidadesPorTira: p.unidadesPorTira,
      precioTira: p.precioTiraCentavos === null ? null : aMonto(p.precioTiraCentavos),
      precioTiraCentavos: p.precioTiraCentavos,
      empaque: p.empaque,
      existencia: p.existencia,
      imagen: urlImagen(p.id, p.imagenVersion),
      coincidenciaExacta: equivalenteDe === null && p.codigo === q,
      /** Código del producto encontrado del que este es equivalente (null = coincide con lo escrito). */
      equivalenteDe,
      ...ampliacion?.datos.get(p.id),
    });
    const filas: ReturnType<typeof fila>[] = [];
    const mostrados = new Set<number>();
    for (const p of encontrados) {
      filas.push(fila(p, null));
      mostrados.add(p.id);
    }
    // Cada equivalente va justo debajo del primer encontrado que lo trae (y una sola vez).
    for (const e of ampliacion?.equivalentes ?? []) {
      const origen = encontrados.find((p) => p.id === e.origen)!;
      const debajo = filas.findIndex((f) => f.id === e.origen);
      const nuevas = e.ids
        .filter((id) => !mostrados.has(id) && porId.has(id))
        .map((id) => (mostrados.add(id), fila(porId.get(id)!, origen.codigo)))
        .sort((a, b) => Number(b.existencia > 0) - Number(a.existencia > 0));
      let fin = debajo + 1;
      while (fin < filas.length && filas[fin].equivalenteDe !== null) fin++;
      filas.splice(fin, 0, ...nuevas);
    }
    return filas;
  }

  /** Clientes para el selector de la venta (no requiere el permiso "clientes"). */
  buscarClientes({ q }: BuscarQuery) {
    return this.prisma.cliente.findMany({
      where: { activo: true, ...(q ? { OR: [{ nombre: { contains: q } }, { telefono: { contains: q } }] } : {}) },
      select: { id: true, nombre: true, telefono: true },
      orderBy: [{ id: 'asc' }],
      take: 10,
    });
  }

  crearCliente(dto: ClienteDto) {
    return this.prisma.cliente.create({ data: dto, select: { id: true, nombre: true, telefono: true } });
  }

  async registrar(dto: CrearVentaDto, usuario: UsuarioSesion, cotizacionId?:number) {
    const itemsProducto = dto.items.filter((i) => i.tipo === 'producto');
    const itemsServicio = dto.items.filter((i) => i.tipo === 'servicio');
    const claves = itemsProducto.map((i) => `${i.productoId}-${i.porTira}`);
    if (new Set(claves).size !== claves.length) {
      throw new BadRequestException('Hay un producto repetido en la venta: suma las cantidades en una sola línea.');
    }

    const venta = await this.prisma.$transaction(async (tx) => {
      if(itemsServicio.length) await exigirModulo(tx,'servicios');
      if(cotizacionId) await exigirModulo(tx,'cotizaciones');
      // Se vende con la caja abierta: cada venta queda en el turno del vendedor.
      const turno = await tx.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null }, select: { id: true, abiertaEn: true } });
      if (!turno) throw new ConflictException({ message: 'Abre tu caja antes de vender.', codigo: 'CAJA_CERRADA' });
      await exigirCajaDelDia(tx, turno);

      const cliente = await tx.cliente.findFirst({ where: { id: dto.clienteId, activo: true } });
      if (!cliente) throw new BadRequestException('El cliente seleccionado no existe.');

      const [productos, servicios] = await Promise.all([
        tx.producto.findMany({
          where: { id: { in: itemsProducto.map((i) => i.productoId) }, activo: true },
          include: { presentacion: { select: { nombreCorto: true } } },
        }),
        tx.servicio.findMany({ where: { id: { in: itemsServicio.map((i) => i.servicioId) }, activo: true } }),
      ]);
      const productoPorId = new Map(productos.map((p) => [p.id, p]));
      const servicioPorId = new Map(servicios.map((s) => [s.id, s]));

      // 1) Calcular cada línea con los precios de la base (nunca los del navegador, salvo el precio de un servicio).
      //    Productos: se descuenta FEFO (vence primero) y se anota el lote principal en el detalle.
      const lineas: ReturnType<typeof linea>[] = [];
      for (const item of dto.items) {
        if (item.tipo === 'producto') {
          const producto = productoPorId.get(item.productoId);
          if (!producto) throw new BadRequestException('Uno de los productos ya no está disponible. Recarga la venta.');
          const nombre = `${producto.descripcion} ${producto.presentacion.nombreCorto}`.trim();
          if (item.porTira && (producto.unidadesPorTira <= 1 || producto.precioTiraCentavos === null)) {
            throw new BadRequestException(`"${nombre}" no se vende por empaque.`);
          }
          const precio = item.porTira ? producto.precioTiraCentavos! : producto.precioCentavos;
          const unidadesPorItem = item.porTira ? producto.unidadesPorTira : 1;
          const unidades = item.cantidad * unidadesPorItem;
          if (item.precioEsperado !== undefined && item.precioEsperado !== precio) {
            throw new ConflictException({
              message: `El precio de "${nombre}" cambió a Bs ${aMonto(precio)}. Se actualizó en la venta: revisa el total y vuelve a cobrar.`,
              codigo: 'PRECIO_CAMBIO',
            });
          }
          let partes;
          try {
            partes = await descontarFefo(tx, producto.id, unidades, nombre);
          } catch (e) {
            throw new ConflictException(e instanceof Error ? e.message : `Stock insuficiente de "${nombre}".`);
          }
          const costoTotal = partes.reduce((s, p) => s + p.unidades * p.costoCentavos, 0);
          const costoPorCantidad = Math.round(costoTotal / item.cantidad);
          lineas.push(
            linea(item, precio, item.porTira ? `${producto.descripcion} (${nombreEmpaque(producto.empaque)} x${producto.unidadesPorTira})` : nombre, {
              productoId: producto.id,
              loteId: partes[0]?.loteId,
              // Todos los lotes tocados: al anular, cada uno recibe de vuelta lo que entregó.
              lotes: { create: partes.map((p) => ({ loteId: p.loteId, unidades: p.unidades, costoCentavos: p.costoCentavos })) },
              porTira: item.porTira,
              unidades,
              costoCentavos: costoPorCantidad,
            }),
          );
          continue;
        }
        const servicio = servicioPorId.get(item.servicioId);
        if (!servicio) throw new BadRequestException('Uno de los servicios ya no está disponible. Recarga la venta.');
        lineas.push(linea(item, item.precio, servicio.nombre, { servicioId: servicio.id, costoCentavos: 0 }));
      }

      // 2) Forma de pago: efectivo + QR = total.
      const total = lineas.reduce((suma, l) => suma + l.totalCentavos, 0);
      const pagoQr = dto.pago.metodo === 'qr' ? total : dto.pago.metodo === 'mixto' ? dto.pago.qr : 0;
      if (dto.pago.metodo === 'mixto' && (pagoQr <= 0 || pagoQr >= total)) {
        throw new BadRequestException('En pago mixto el monto por QR debe ser mayor a 0 y menor al total.');
      }
      const pagoEfectivo = total - pagoQr;
      const recibido = pagoEfectivo > 0 ? dto.importeRecibido : null;
      if (recibido !== null && recibido < pagoEfectivo) {
        throw new BadRequestException(`El efectivo recibido (Bs ${aMonto(recibido)}) es menor a lo que se paga en efectivo (Bs ${aMonto(pagoEfectivo)}).`);
      }

      // 3) Guardar la venta (el stock de lotes ya se descontó arriba).
      const registrada=await tx.venta.create({
        data: {
          clienteId: cliente.id,
          usuarioId: usuario.id,
          turnoId: turno.id,
          totalCentavos: total,
          pagoEfectivoCentavos: pagoEfectivo,
          pagoQrCentavos: pagoQr,
          importeRecibidoCentavos: recibido,
          cambioCentavos: recibido === null ? null : recibido - pagoEfectivo,
          detalles: { create: lineas },
        },
        include: detalleVenta,
      });
      if(cotizacionId){
        const cambio=await tx.cotizacion.updateMany({where:{id:cotizacionId,estado:'APROBADA',ventaId:null,vence:{gt:new Date()},totalCentavos:total},data:{estado:'CONVERTIDA',ventaId:registrada.id}});
        if(!cambio.count) throw new ConflictException('La cotización ya no está disponible para cobrar.');
        await tx.cambioCotizacion.create({data:{cotizacionId,usuarioId:usuario.id,estado:'CONVERTIDA'}});
      }
      return registrada;
    });

    // Avisar a todas las pantallas: cambió el stock y hay una venta nueva.
    const productoIds = [...new Set(venta.detalles.flatMap((d) => (d.productoId ? [d.productoId] : [])))];
    if (productoIds.length) this.eventos.emitir('productos:actualizados', { ids: productoIds, motivo: 'venta' });
    void this.notificaciones.productosAgotados(productoIds, usuario);
    this.eventos.emitir('venta:registrada', {
      id: venta.id,
      total: aMonto(venta.totalCentavos),
      cliente: venta.cliente.nombre,
      usuario: { id: usuario.id, nombre: usuario.nombre },
    });
    return formatearVenta(venta);
  }

  /**
   * Anula una venta: la marca (no se borra) y deja registrado quién, cuándo y por qué.
   * Si devolverStock es true, las unidades vuelven al mismo lote (o a uno del producto).
   */
  async anular(id: number, dto: AnularVentaDto, usuario: UsuarioSesion) {
    const venta = await this.prisma.$transaction(async (tx) => {
      // Marcar solo si sigue vigente: si dos personas anulan a la vez, la segunda falla
      // y el stock no se devuelve dos veces.
      const { count } = await tx.venta.updateMany({
        where: { id, activo: true, anulada: false },
        data: { anulada: true, anuladaEn: new Date(), anuladaPorId: usuario.id, motivoAnulacion: textoMotivo(dto) },
      });
      if (count === 0) {
        const existe = await tx.venta.findFirst({ where: { id, activo: true }, select: { anulada: true } });
        if (!existe) throw new NotFoundException('Venta no encontrada');
        throw new ConflictException('Esta venta ya fue anulada.');
      }

      const detalles = dto.devolverStock
        ? await tx.detalleVenta.findMany({ where: { ventaId: id, productoId: { not: null } }, include: { lotes: true } })
        : [];
      const productosDevueltos = new Set<number>();
      for (const d of detalles) {
        // Cada lote recupera lo que entregó. Las ventas anteriores a detalle_venta_lote solo
        // guardaron el primer lote: todo vuelve a ese (o al más reciente del producto).
        const devoluciones = d.lotes.length
          ? d.lotes.map((l) => ({ loteId: l.loteId, unidades: l.unidades }))
          : [{ loteId: d.loteId ?? (await loteParaDevolucion(tx, d.productoId!)), unidades: d.unidades || d.cantidad }];
        for (const { loteId, unidades } of devoluciones) {
          await tx.lote.update({ where: { id: loteId }, data: { existencia: { increment: unidades }, activo: true } });
        }
        productosDevueltos.add(d.productoId!);
      }
      if (productosDevueltos.size) await sincronizarExistencia(tx, productosDevueltos);
      return tx.venta.findUniqueOrThrow({ where: { id }, include: detalleVenta });
    });

    const productoIds = [...new Set(venta.detalles.flatMap((d) => (d.productoId ? [d.productoId] : [])))];
    if (productoIds.length) this.eventos.emitir('productos:actualizados', { ids: productoIds, motivo: 'anulacion' });
    this.eventos.emitir('venta:anulada', {
      id: venta.id,
      total: aMonto(venta.totalCentavos),
      usuario: { id: usuario.id, nombre: usuario.nombre },
    });
    void this.notificaciones.sistema({
      categoria: 'venta',
      titulo: `Venta N° ${String(venta.id).padStart(6, '0')} anulada (Bs ${aMonto(venta.totalCentavos)})`,
      mensaje: `${usuario.nombre}: ${venta.motivoAnulacion ?? ''}`,
      enlace: '/ventas',
      permiso: 'ventas',
      creadoPor: usuario,
    });
    return formatearVenta(venta);
  }

  /** Condiciones del historial (las mismas para la pantalla y para exportar). */
  private filtroListado(query: Omit<ListadoVentasQuery, 'pagina' | 'porPagina'>): Prisma.VentaWhereInput {
    const where: Prisma.VentaWhereInput = { activo: true };
    if (query.estado === 'validas') where.anulada = false;
    if (query.estado === 'anuladas') where.anulada = true;
    const PAGO: Record<'efectivo' | 'qr' | 'mixto', Prisma.VentaWhereInput> = {
      efectivo: { pagoQrCentavos: 0 },
      qr: { pagoQrCentavos: { gt: 0 }, pagoEfectivoCentavos: 0 },
      mixto: { pagoQrCentavos: { gt: 0 }, pagoEfectivoCentavos: { gt: 0 } },
    };
    if (query.metodos.length) where.AND = [{ OR: query.metodos.map((m) => PAGO[m]) }];
    if (query.usuarioIds.length) where.usuarioId = { in: query.usuarioIds };
    if (query.clienteId) where.clienteId = query.clienteId;
    if (query.q) {
      const id = Number(query.q.replace(/^#/, ''));
      where.OR = [{ cliente: { nombre: { contains: query.q } } }, ...(Number.isInteger(id) && id > 0 ? [{ id }] : [])];
    }
    if (query.desde || query.hasta) {
      where.fecha = {
        ...(query.desde ? { gte: inicioDelDia(query.desde) } : {}),
        ...(query.hasta ? { lt: inicioDelDia(query.hasta, 1) } : {}),
      };
    }
    return where;
  }

  /** Usuarios que pueden aparecer como vendedor (para el filtro del historial). */
  vendedores() {
    return this.prisma.usuario.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } });
  }

  /** Historial completo con los filtros, listo para PDF o Excel. */
  async exportar(query: ExportarVentasQuery): Promise<Exportable> {
    const where = this.filtroListado(query);
    const [ventas, suma, vendedores, cliente] = await Promise.all([
      this.prisma.venta.findMany({
        where,
        include: { cliente: { select: { nombre: true } }, usuario: { select: { nombre: true } }, _count: { select: { detalles: true } } },
        orderBy: ordenListado(query, ORDEN_VENTAS, [{ id: 'desc' }]),
        take: MAXIMO_FILAS + 1,
      }),
      this.prisma.venta.aggregate({
        where: { AND: [where, { anulada: false }] },
        _sum: { totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true },
        _count: true,
      }),
      query.usuarioIds.length ? this.prisma.usuario.findMany({ where: { id: { in: query.usuarioIds } }, select: { nombre: true }, orderBy: { nombre: 'asc' } }) : [],
      query.clienteId ? this.prisma.cliente.findUnique({ where: { id: query.clienteId }, select: { nombre: true } }) : null,
    ]);
    const PAGO = { efectivo: 'Efectivo', qr: 'QR', mixto: 'Mixto' } as const;
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Estado', { todas: null, validas: 'Válidas', anuladas: 'Anuladas' }[query.estado]);
    filtro(filtros, 'Pago', query.metodos.map((m) => PAGO[m]).join(', '));
    filtro(filtros, vendedores.length > 1 ? 'Vendedores' : 'Vendedor', vendedores.map((v) => v.nombre).join(', '));
    filtro(filtros, 'Cliente', cliente?.nombre);
    filtro(filtros, 'Período', periodoTexto(query.desde, query.hasta));
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    const lista = ventas.slice(0, MAXIMO_FILAS);
    const totalBs = (suma._sum.totalCentavos ?? 0) / 100;
    const efectivoBs = (suma._sum.pagoEfectivoCentavos ?? 0) / 100;
    const qrBs = (suma._sum.pagoQrCentavos ?? 0) / 100;
    return {
      titulo: 'Historial de ventas',
      archivo: 'ventas',
      filtros,
      resumen: [
        { etiqueta: 'Total vendido', valor: `Bs ${totalBs.toFixed(2)}` },
        { etiqueta: 'Cobrado en efectivo', valor: `Bs ${efectivoBs.toFixed(2)}` },
        { etiqueta: 'Cobrado por QR', valor: `Bs ${qrBs.toFixed(2)}` },
        { etiqueta: 'Ventas válidas', valor: String(suma._count) },
        { etiqueta: 'Anuladas', valor: String(lista.filter((v) => v.anulada).length) },
      ],
      columnas: [
        { titulo: 'N°', ancho: 8, tipo: 'entero' },
        { titulo: 'Fecha', ancho: 16, tipo: 'fechaHora' },
        { titulo: 'Cliente', ancho: 26 },
        { titulo: 'Vendedor', ancho: 20 },
        { titulo: 'Ítems', ancho: 7, tipo: 'entero' },
        { titulo: 'Pago', ancho: 9 },
        { titulo: 'Efectivo (Bs)', ancho: 12, tipo: 'dinero' },
        { titulo: 'QR (Bs)', ancho: 11, tipo: 'dinero' },
        { titulo: 'Total (Bs)', ancho: 12, tipo: 'dinero' },
        { titulo: 'Estado', ancho: 10 },
      ],
      filas: lista.map((v) => [
        v.id,
        v.fecha,
        v.cliente.nombre,
        v.usuario.nombre,
        v._count.detalles,
        PAGO[metodoPago(v)],
        v.pagoEfectivoCentavos / 100,
        v.pagoQrCentavos / 100,
        v.totalCentavos / 100,
        v.anulada ? 'Anulada' : 'Válida',
      ]),
      pie: [null, null, null, null, null, 'Total', efectivoBs, qrBs, totalBs, null],
      resaltar: (f) => (f[9] === 'Anulada' ? 'gris' : undefined),
      recortado: ventas.length > MAXIMO_FILAS,
    };
  }

  async listar(query: ListadoVentasQuery) {
    const where = this.filtroListado(query);
    const [ventas, total, suma] = await this.prisma.$transaction([
      this.prisma.venta.findMany({
        where,
        include: { cliente: { select: { nombre: true } }, usuario: { select: { nombre: true } }, _count: { select: { detalles: true } } },
        orderBy: ordenListado(query, ORDEN_VENTAS, [{ id: 'desc' }]),
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.venta.count({ where }),
      // El total vendido nunca incluye ventas anuladas.
      this.prisma.venta.aggregate({
        where: { AND: [where, { anulada: false }] },
        _sum: { totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true },
        _count: true,
      }),
    ]);
    const datos = ventas.map((v) => ({
      id: v.id,
      fecha: v.fecha.toISOString(),
      cliente: v.cliente.nombre,
      usuario: v.usuario.nombre,
      productos: v._count.detalles,
      total: aMonto(v.totalCentavos),
      // Lo cobrado en cada forma (en una venta mixta se reparte el total).
      efectivo: aMonto(v.pagoEfectivoCentavos),
      qr: aMonto(v.pagoQrCentavos),
      metodoPago: metodoPago(v),
      anulada: v.anulada,
    }));
    // Totales de todas las ventas del filtro (no solo de esta página). Lo cobrado por QR incluye
    // la parte por QR de las ventas mixtas (y lo mismo con el efectivo).
    return {
      ...paginar(datos, total, query),
      totalVendido: aMonto(suma._sum.totalCentavos ?? 0),
      cobradoEfectivo: aMonto(suma._sum.pagoEfectivoCentavos ?? 0),
      cobradoQr: aMonto(suma._sum.pagoQrCentavos ?? 0),
      ventasValidas: suma._count,
    };
  }

  /** Ventas del vendedor en su turno abierto (o de hoy si no tiene turno): para reimprimir tickets. */
  async mias(usuario: UsuarioSesion) {
    const turno = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null }, select: { id: true } });
    const hoy = new Date();
    const ventas = await this.prisma.venta.findMany({
      where: turno
        ? { turnoId: turno.id, activo: true }
        : { usuarioId: usuario.id, activo: true, fecha: { gte: new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) } },
      include: { cliente: { select: { nombre: true } }, _count: { select: { detalles: true } } },
      orderBy: { id: 'desc' },
      take: 200,
    });
    return ventas.map((v) => ({
      id: v.id,
      fecha: v.fecha.toISOString(),
      cliente: v.cliente.nombre,
      productos: v._count.detalles,
      total: aMonto(v.totalCentavos),
      metodoPago: metodoPago(v),
      anulada: v.anulada,
    }));
  }

  async obtener(id: number) {
    return formatearVenta(await this.obtenerCompleta(id));
  }

  async obtenerCompleta(id: number): Promise<VentaCompleta> {
    const venta = await this.prisma.venta.findFirst({ where: { id, activo: true }, include: detalleVenta });
    if (!venta) throw new NotFoundException('Venta no encontrada');
    return venta;
  }
}

type DatosLinea = {
  productoId?: number;
  loteId?: number;
  lotes?: { create: { loteId: number; unidades: number; costoCentavos: number }[] };
  servicioId?: number;
  porTira?: boolean;
  unidades?: number;
  costoCentavos: number;
};

/** Ventas sin lote: se devuelven al lote más reciente del producto (o a uno nuevo). */
async function loteParaDevolucion(tx: Prisma.TransactionClient, productoId: number): Promise<number> {
  const lote = await tx.lote.findFirst({ where: { productoId, activo: true }, orderBy: { id: 'desc' } });
  if (lote) return lote.id;
  const nuevo = await tx.lote.create({ data: { productoId, cantidadInicial: 0, existencia: 0, costoCentavos: 0 } });
  return nuevo.id;
}

function linea(item: { cantidad: number; descuento: number }, precio: number, descripcion: string, datos: DatosLinea) {
  const subtotal = precio * item.cantidad;
  if (item.descuento > subtotal) {
    throw new BadRequestException(`El descuento de "${descripcion}" supera el importe de la línea.`);
  }
  return {
    unidades: 0,
    ...datos,
    descripcion,
    cantidad: item.cantidad,
    precioCentavos: precio,
    descuentoCentavos: item.descuento,
    totalCentavos: subtotal - item.descuento,
  };
}

export function metodoPago(v: { pagoEfectivoCentavos: number; pagoQrCentavos: number }): 'efectivo' | 'qr' | 'mixto' {
  if (v.pagoQrCentavos > 0 && v.pagoEfectivoCentavos > 0) return 'mixto';
  return v.pagoQrCentavos > 0 ? 'qr' : 'efectivo';
}

function formatearVenta(v: VentaCompleta) {
  return {
    id: v.id,
    fecha: v.fecha.toISOString(),
    cliente: v.cliente,
    usuario: v.usuario,
    total: aMonto(v.totalCentavos),
    pago: { metodo: metodoPago(v), efectivo: aMonto(v.pagoEfectivoCentavos), qr: aMonto(v.pagoQrCentavos) },
    importeRecibido: v.importeRecibidoCentavos === null ? null : aMonto(v.importeRecibidoCentavos),
    cambio: v.cambioCentavos === null ? null : aMonto(v.cambioCentavos),
    anulacion:
      v.anulada && v.anuladaEn
        ? { fecha: v.anuladaEn.toISOString(), motivo: v.motivoAnulacion ?? '', usuario: v.anuladaPor }
        : null,
    detalles: v.detalles.map((d) => ({
      id: d.id,
      tipo: d.servicioId ? ('servicio' as const) : ('producto' as const),
      descripcion: d.descripcion,
      codigo: d.producto?.codigo ?? '',
      porTira: d.porTira,
      fraccion: d.fraccion,
      cantidad: d.cantidad,
      precio: aMonto(d.precioCentavos),
      descuento: aMonto(d.descuentoCentavos),
      total: aMonto(d.totalCentavos),
    })),
  };
}

/** Medianoche local del día indicado (+N días), para filtrar por fecha de venta. */
function inicioDelDia(fecha: string, sumarDias = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + sumarDias);
}

// "Devolución del cliente: trajo la caja sin abrir" (+ aviso si no volvió al inventario).
function textoMotivo(dto: AnularVentaDto): string {
  const base = `${dto.tipo}: ${dto.descripcion}`;
  return dto.devolverStock ? base : `${base} (no se devolvió al inventario)`;
}
