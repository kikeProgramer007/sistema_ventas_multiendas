import { crearAppDePrueba, CLAVE_ADMIN, diasDesdeHoy, type AppDePrueba } from './utils/app-de-prueba.js';

/**
 * Flujos comunes que deben comportarse igual en todos los rubros. Cuando se corrige algo en
 * ventas, inventario o búsqueda, esta matriz dice si se rompió alguno de los dos rubros.
 */
describe.each(['FARMACIA', 'REPUESTOS'] as const)('Flujos comunes en %s', (rubro) => {
  let t: AppDePrueba;
  let admin: string;

  beforeAll(async () => {
    t = await crearAppDePrueba({ rubro });
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const auth = () => ({ Authorization: `Bearer ${admin}` });
  const vender = (items: object[]) => t.http().post('/api/ventas').set(auth()).send({ items });
  const prod = (productoId: number, cantidad: number) => ({ tipo: 'producto', productoId, cantidad });
  const anular = (id: number) =>
    t.http().post(`/api/ventas/${id}/anular`).set(auth()).send({ tipo: 'Devolución del cliente', descripcion: 'Prueba de devolución', devolverStock: true });

  /** Producto sin stock inicial con lotes propios (cantidad, costo y vencimiento). */
  async function productoConLotes(lotes: { existencia: number; costo: number; vencimiento: string | null }[]) {
    const p = await t.crearProducto({ existencia: 0 });
    const ids: number[] = [];
    for (const l of lotes) {
      const creado = await t.prisma.lote.create({
        data: {
          productoId: p.id,
          cantidadInicial: l.existencia,
          existencia: l.existencia,
          costoCentavos: l.costo,
          vencimiento: l.vencimiento ? new Date(`${l.vencimiento}T00:00:00`) : null,
        },
      });
      ids.push(creado.id);
    }
    const total = lotes.reduce((s, l) => s + l.existencia, 0);
    await t.prisma.producto.update({ where: { id: p.id }, data: { existencia: total } });
    return { id: p.id, lotes: ids };
  }
  const existenciaLotes = async (ids: number[]) =>
    Promise.all(ids.map(async (id) => (await t.prisma.lote.findUniqueOrThrow({ where: { id } })).existencia));

  it('la venta descuenta el stock y la anulación lo devuelve', async () => {
    const p = await t.crearProducto({ existencia: 10 });
    const venta = await vender([prod(p.id, 3)]).expect(201);
    expect(await t.stock(p.id)).toBe(7);
    await anular(venta.body.id).expect(200);
    expect(await t.stock(p.id)).toBe(10);
  });

  it('no vende más de lo que hay y no guarda nada', async () => {
    const p = await t.crearProducto({ existencia: 2 });
    await vender([prod(p.id, 5)]).expect(409);
    expect(await t.stock(p.id)).toBe(2);
  });

  it('una venta que tomó de varios lotes devuelve a cada lote lo que le quitó', async () => {
    // Lote A vence antes (se vende primero), lote B después; sin fecha al final.
    const vence = rubro === 'FARMACIA';
    const p = await productoConLotes([
      { existencia: 2, costo: 500, vencimiento: vence ? diasDesdeHoy(30) : null },
      { existencia: 5, costo: 700, vencimiento: vence ? diasDesdeHoy(300) : null },
    ]);
    const venta = await vender([prod(p.id, 4)]).expect(201);
    expect(await existenciaLotes(p.lotes)).toEqual([0, 3]);
    // Costo de la línea: 2 × 5.00 + 2 × 7.00 = 24.00 → 6.00 por unidad
    const detalle = await t.prisma.detalleVenta.findFirstOrThrow({ where: { ventaId: venta.body.id } });
    expect(detalle.costoCentavos).toBe(600);

    await anular(venta.body.id).expect(200);
    expect(await existenciaLotes(p.lotes)).toEqual([2, 5]);
    expect(await t.stock(p.id)).toBe(7);
  });

  it('anular una compra anterior a los lotes descuenta del stock actual y deja lotes y existencia cuadrados', async () => {
    const p = await productoConLotes([{ existencia: 8, costo: 500, vencimiento: null }]);
    // Compra registrada antes de que existieran los lotes: tiene detalle pero ningún lote propio.
    const compra = await t.prisma.compra.create({
      data: { usuarioId: 1, totalCentavos: 1500, detalles: { create: [{ productoId: p.id, cantidad: 3, costoCentavos: 500 }] } },
    });
    await t.http().post(`/api/compras/${compra.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Cargada dos veces' }).expect(200);
    expect(await t.stock(p.id)).toBe(5);
    expect(await existenciaLotes(p.lotes)).toEqual([5]);
  });

  it('la búsqueda por código y nombre es la misma en caja, compras y listado', async () => {
    const p = await t.crearProducto({ existencia: 1, codigo: `COMUN-${rubro}` });
    const esperado = expect.arrayContaining([expect.objectContaining({ id: p.id })]);
    const caja = await t.http().get(`/api/ventas/productos?q=COMUN-${rubro}`).set(auth()).expect(200);
    const compras = await t.http().get(`/api/compras/productos?q=COMUN-${rubro}`).set(auth()).expect(200);
    const listado = await t.http().get(`/api/productos?q=COMUN-${rubro}`).set(auth()).expect(200);
    expect(caja.body).toEqual(esperado);
    expect(compras.body).toEqual(esperado);
    expect(listado.body.datos ?? listado.body.items ?? listado.body).toEqual(esperado);
  });

  it('busca palabra por palabra, en cualquier orden y en campos distintos', async () => {
    const p = await t.crearProducto({ existencia: 2 });
    await t.prisma.producto.update({ where: { id: p.id }, data: { descripcion: `Filtro aceite D13 ${rubro}` } });
    if (rubro === 'REPUESTOS') {
      const marca = await t.prisma.marca.upsert({ where: { nombre: 'Volvoxa' }, create: { nombre: 'Volvoxa' }, update: {} });
      await t.prisma.productoRepuesto.upsert({
        where: { productoId: p.id },
        create: { productoId: p.id, parte: '', oem: '', procedencia: '', marcaId: marca.id },
        update: { marcaId: marca.id },
      });
    } else {
      await t.prisma.productoFarmacia.update({ where: { productoId: p.id }, data: { nombreGenerico: 'Volvoxa' } });
    }
    const ids = async (q: string) =>
      ((await t.http().get(`/api/ventas/productos?q=${encodeURIComponent(q)}`).set(auth()).expect(200)).body as { id: number }[]).map((x) => x.id);
    // "Volvoxa" está en la ficha (marca o genérico) y "D13" en el nombre.
    expect(await ids('Volvoxa D13')).toContain(p.id);
    expect(await ids(`d13 ${rubro} filtro`)).toContain(p.id);
    expect(await ids('Volvoxa D99')).not.toContain(p.id);
    const listado = (await t.http().get(`/api/productos?q=${encodeURIComponent('aceite Volvoxa')}`).set(auth()).expect(200)).body;
    expect((listado.datos as { id: number }[]).map((x) => x.id)).toContain(p.id);
  });

  it('solo busca por OEM, equivalentes y vehículo en tiendas de Repuestos', async () => {
    // Una ficha de repuesto huérfana (por ejemplo, de una importación antigua) no debe aparecer
    // en la caja de una farmacia: el filtro vehicular solo corre en el rubro Repuestos.
    const p = await t.crearProducto({ existencia: 4 });
    await t.prisma.productoRepuesto.upsert({
      where: { productoId: p.id },
      create: { productoId: p.id, parte: 'FLT-1', oem: 'OEM-77821', procedencia: '', referencias: { create: [{ codigo: 'EQV-55' }] } },
      update: { oem: 'OEM-77821', referencias: { create: [{ codigo: 'EQV-55' }] } },
    });
    for (const q of ['OEM-77821', 'EQV-55']) {
      const caja = await t.http().get(`/api/ventas/productos?q=${q}`).set(auth()).expect(200);
      const ids = (caja.body as { id: number }[]).map((x) => x.id);
      if (rubro === 'REPUESTOS') expect(ids).toContain(p.id);
      else expect(ids).not.toContain(p.id);
    }
  });
});
