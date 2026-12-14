import { crearAppDePrueba, CLAVE_ADMIN, diasDesdeHoy, type AppDePrueba } from './utils/app-de-prueba.js';

// Compras, ajustes de stock y alertas de inventario.
describe('Inventario: compras y alertas', () => {
  let t: AppDePrueba;
  let admin: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    proveedorId = (await t.http().post('/api/proveedores').set('Authorization', `Bearer ${admin}`).send({ nombre: 'Droguería Inti', nit: '1020304' }).expect(201)).body.id;
  });
  afterAll(() => t.cerrar());

  let proveedorId: number;
  const comprar = (items: object[], token = admin, extra: object = {}) =>
    t.http().post('/api/compras').set('Authorization', `Bearer ${token}`).send({ proveedorId, documento: 'F-123', items, ...extra });
  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });

  describe('compras', () => {
    it('cada línea suma unidades al stock y guarda el costo', async () => {
      const p = await t.crearProducto({ existencia: 5, precio: 1000 });
      const res = await comprar([{ productoId: p.id, cantidad: 100, costo: '6.50' }]).expect(201);

      expect(res.body.total).toBe('650.00');
      expect(res.body.items[0]).toMatchObject({ cantidad: 100, costo: '6.50' });
      expect(await t.stock(p.id)).toBe(105);
      const producto = (await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body;
      expect(producto.precioCompra).toBe('6.50');
    });

    it('puede actualizar el precio de venta del producto', async () => {
      const p = await t.crearProducto({ existencia: 0, precio: 1000 });
      await comprar([{ productoId: p.id, cantidad: 10, costo: '9', precioVenta: '14.50' }]).expect(201);
      const producto = (await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body;
      expect(producto.precio).toBe('14.50');
      expect(producto.existencia).toBe(10);
    });

    it('un vendedor con permiso "compras" registra una compra de emergencia, pero no la puede anular', async () => {
      const vendedor = (await t.crearUsuario('vendedor', ['nueva_venta', 'compras'])).token;
      const p = await t.crearProducto({ existencia: 0 });
      const compra = (await comprar([{ productoId: p.id, cantidad: 3, costo: '5' }], vendedor).expect(201)).body;
      expect(compra.usuario.nombre).toBe('vendedor');
      await t.http().post(`/api/compras/${compra.id}/anular`).set(auth(vendedor)).send({ tipo: 'Otro', descripcion: 'Me equivoqué' }).expect(403);
    });

    it('el administrador anula una compra intacta: el stock vuelve atrás', async () => {
      const p = await t.crearProducto({ existencia: 5 });
      const compra = (await comprar([{ productoId: p.id, cantidad: 20, costo: '5' }]).expect(201)).body;
      expect(await t.stock(p.id)).toBe(25);
      await t.http().post(`/api/compras/${compra.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Cargada dos veces' }).expect(200);
      expect(await t.stock(p.id)).toBe(5);
    });

    it('no se puede anular una compra de la que ya se vendió algo', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      const compra = (await comprar([{ productoId: p.id, cantidad: 20, costo: '5' }]).expect(201)).body;
      await t.http().post('/api/ventas').set(auth()).send({ items: [{ tipo: 'producto', productoId: p.id, cantidad: 1 }] }).expect(201);
      const res = await t.http().post(`/api/compras/${compra.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Cargada dos veces' }).expect(409);
      expect(res.body.message).toContain('ajuste');
      expect(await t.stock(p.id)).toBe(19);
    });

    it('un proveedor que no existe se rechaza', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      await comprar([{ productoId: p.id, cantidad: 1, costo: '1' }], admin, { proveedorId: 9999 }).expect(400);
    });

    it('la compra muestra el nombre del proveedor del catálogo', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      const compra = (await comprar([{ productoId: p.id, cantidad: 1, costo: '1' }]).expect(201)).body;
      expect(compra.proveedor).toEqual({ id: proveedorId, nombre: 'Droguería Inti' });
      const lista = (await t.http().get('/api/compras?q=Inti').set(auth()).expect(200)).body;
      expect(lista.datos.some((c: { id: number }) => c.id === compra.id)).toBe(true);
    });

    it('con proveedor, sugiere lo que ya se le compró con su último costo', async () => {
      const p = await t.crearProducto({ existencia: 0, codigo: 'PROV-SUG' });
      await comprar([{ productoId: p.id, cantidad: 5, costo: '2.40' }]).expect(201);
      const sugeridos = (await t.http().get(`/api/compras/productos?proveedorId=${proveedorId}`).set(auth()).expect(200)).body;
      expect(sugeridos.find((x: { id: number }) => x.id === p.id)).toMatchObject({ delProveedor: { costo: '2.40' } });
      const sinProveedor = (await t.http().get('/api/compras/productos?q=PROV-SUG').set(auth()).expect(200)).body;
      expect(sinProveedor[0]).toMatchObject({ id: p.id, exacto: true, delProveedor: null });
      expect((await t.http().get('/api/compras/productos').set(auth()).expect(200)).body).toEqual([]);
    });

    it('sin permiso "compras" no entra', async () => {
      const cajero = (await t.crearUsuario('cajero', ['nueva_venta'])).token;
      await t.http().get('/api/compras').set(auth(cajero)).expect(403);
    });
  });

  describe('ajustes de inventario', () => {
    it('resta o suma stock con motivo y queda registrado', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      await t.http().post(`/api/productos/${p.id}/ajustes`).set(auth()).send({ cantidad: -3, motivo: 'Rotura de frascos' }).expect(201);
      expect(await t.stock(p.id)).toBe(7);
      const ajuste = await t.prisma.ajusteInventario.findFirstOrThrow({ where: { productoId: p.id } });
      expect(ajuste).toMatchObject({ cantidad: -3, motivo: 'Rotura de frascos' });
    });

    // La existencia del producto y la suma de sus lotes deben coincidir siempre.
    const enLotes = async (productoId: number) =>
      (await t.prisma.lote.aggregate({ where: { productoId, activo: true }, _sum: { existencia: true } }))._sum.existencia ?? 0;
    const ajustar = (id: number, cantidad: number, motivo = 'Conteo físico') =>
      t.http().post(`/api/productos/${id}/ajustes`).set(auth()).send({ cantidad, motivo }).expect(201);

    it('la baja se descuenta de los lotes (no reaparece en el siguiente movimiento)', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      await ajustar(p.id, -2, 'Rotura de frascos');
      expect(await t.stock(p.id)).toBe(8);
      expect(await enLotes(p.id)).toBe(8);
      // Otro movimiento que recalcula la existencia con los lotes: antes volvía a 10 - 0 = 10 (ahora 9).
      await ajustar(p.id, 1);
      expect(await t.stock(p.id)).toBe(9);
      expect(await enLotes(p.id)).toBe(9);
    });

    it('al restar, descuenta primero de los lotes vencidos', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      const ayer = new Date(Date.now() - 86_400_000);
      const enUnAnio = new Date(Date.now() + 365 * 86_400_000);
      const vencido = await t.prisma.lote.create({ data: { productoId: p.id, vencimiento: ayer, cantidadInicial: 5, existencia: 5, costoCentavos: 100 } });
      const vigente = await t.prisma.lote.create({ data: { productoId: p.id, vencimiento: enUnAnio, cantidadInicial: 5, existencia: 5, costoCentavos: 100 } });
      await t.prisma.producto.update({ where: { id: p.id }, data: { existencia: 10 } });
      await ajustar(p.id, -3, 'Vencidos retirados');
      expect((await t.prisma.lote.findUniqueOrThrow({ where: { id: vencido.id } })).existencia).toBe(2);
      expect((await t.prisma.lote.findUniqueOrThrow({ where: { id: vigente.id } })).existencia).toBe(5);
      expect(await t.stock(p.id)).toBe(7);
      // Sin stock al final, para no aparecer en los reportes de vencimientos de otras pruebas.
      await ajustar(p.id, -7, 'Limpieza de la prueba');
    });

    it('repara bajas antiguas que no se habían descontado de los lotes', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      await t.prisma.lote.create({ data: { productoId: p.id, cantidadInicial: 10, existencia: 10, costoCentavos: 100 } });
      // Así quedaba un producto tras una baja de 2 con el ajuste anterior: existencia 8, lotes 10.
      await t.prisma.producto.update({ where: { id: p.id }, data: { existencia: 8 } });
      await ajustar(p.id, 1);
      expect(await t.stock(p.id)).toBe(9);
      expect(await enLotes(p.id)).toBe(9);
    });

    it('la vista previa muestra los lotes que cambiarían sin guardar nada', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      const ayer = new Date(Date.now() - 86_400_000);
      const enUnAnio = new Date(Date.now() + 365 * 86_400_000);
      const vencido = await t.prisma.lote.create({ data: { productoId: p.id, numero: 'A12', vencimiento: ayer, cantidadInicial: 4, existencia: 4, costoCentavos: 100 } });
      const vigente = await t.prisma.lote.create({ data: { productoId: p.id, numero: 'B07', vencimiento: enUnAnio, cantidadInicial: 3, existencia: 3, costoCentavos: 100 } });
      await t.prisma.producto.update({ where: { id: p.id }, data: { existencia: 7 } });
      const vista = (await t.http().get(`/api/productos/${p.id}/ajustes/vista-previa?cantidad=-5`).set(auth()).expect(200)).body;
      expect(vista).toMatchObject({ existenciaFinal: 2, error: null });
      expect(vista.lotes).toEqual([
        expect.objectContaining({ id: vencido.id, numero: 'A12', vencido: true, antes: 4, despues: 0 }),
        expect.objectContaining({ id: vigente.id, numero: 'B07', vencido: false, antes: 3, despues: 2 }),
      ]);
      // No guardó nada.
      expect(await t.stock(p.id)).toBe(7);
      expect(await enLotes(p.id)).toBe(7);
      expect(await t.prisma.ajusteInventario.count({ where: { productoId: p.id } })).toBe(0);
      // Si se quiere restar más de lo que hay, avisa el error en vez de fallar.
      const imposible = (await t.http().get(`/api/productos/${p.id}/ajustes/vista-previa?cantidad=-9`).set(auth()).expect(200)).body;
      expect(imposible.error).toContain('tiene 7');
      await ajustar(p.id, -7, 'Limpieza de la prueba');
    });

    it('no deja el stock en negativo', async () => {
      const p = await t.crearProducto({ existencia: 2 });
      const res = await t.http().post(`/api/productos/${p.id}/ajustes`).set(auth()).send({ cantidad: -5, motivo: 'Conteo físico' }).expect(400);
      expect(res.body.message).toContain('tiene 2');
      expect(await t.stock(p.id)).toBe(2);
    });
  });

  describe('vencimiento en productos', () => {
    it('el listado muestra el vencimiento más próximo, su estado y cuántos lotes tienen stock', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      await comprar([
        { productoId: p.id, cantidad: 5, costo: '1.00', vencimiento: diasDesdeHoy(300), numero: 'L-LEJOS' },
        { productoId: p.id, cantidad: 3, costo: '1.00', vencimiento: diasDesdeHoy(20), numero: 'L-CERCA' },
      ]).expect(201);
      const item = (await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body;
      expect(item.vence).toEqual({ fecha: diasDesdeHoy(20), estado: 'por_vencer' });
      expect(item.lotesConStock).toBe(2);

      // Ficha "Ver": lotes con stock, primero el que vence antes, con la compra de origen.
      const ficha = (await t.http().get(`/api/productos/${p.id}/lotes`).set(auth()).expect(200)).body;
      expect(ficha.lotes.map((l: { numero: string }) => l.numero)).toEqual(['L-CERCA', 'L-LEJOS']);
      expect(ficha.lotes[0]).toMatchObject({ existencia: 3, estado: 'por_vencer', compra: { documento: 'F-123', proveedor: 'Droguería Inti' } });

      // Al acabarse el lote que vence antes, pasa al siguiente.
      await t.http().post(`/api/productos/${p.id}/ajustes`).set(auth()).send({ cantidad: -3, motivo: 'Vencido retirado' }).expect(201);
      const despues = (await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body;
      expect(despues.vence).toEqual({ fecha: diasDesdeHoy(300), estado: 'ok' });
      expect(despues.lotesConStock).toBe(1);

      // Se puede ordenar por vencimiento: los que no vencen van al final.
      const sinVencimiento = await t.crearProducto({ existencia: 4 });
      const orden = (await t.http().get('/api/productos?orden=vence&dir=asc&porPagina=100').set(auth()).expect(200)).body.datos as { id: number }[];
      expect(orden.findIndex((x) => x.id === p.id)).toBeLessThan(orden.findIndex((x) => x.id === sinVencimiento.id));

      // Sin stock al final, para no aparecer en los reportes de vencimientos de otras pruebas.
      await t.http().post(`/api/productos/${p.id}/ajustes`).set(auth()).send({ cantidad: -5, motivo: 'Limpieza de la prueba' }).expect(201);
      expect((await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body.vence).toBeNull();
    });
  });

  describe('alertas', () => {
    it('stock bajo según el mínimo de cada producto, y agotados aparte', async () => {
      const base = (await t.http().get('/api/productos/resumen').set(auth()).expect(200)).body;
      await t.crearProducto({ existencia: 4, stockMinimo: 5 }); // bajo
      await t.crearProducto({ existencia: 6, stockMinimo: 5 }); // ok
      await t.crearProducto({ existencia: 0 }); // agotado
      const r = (await t.http().get('/api/productos/resumen').set(auth()).expect(200)).body;
      expect(r.stockBajo - base.stockBajo).toBe(1);
      expect(r.agotados - base.agotados).toBe(1);
    });

    it('el resumen ya no cuenta vencimientos', async () => {
      const r = (await t.http().get('/api/productos/resumen').set(auth()).expect(200)).body;
      expect(r).not.toHaveProperty('porVencer');
      const venc = (await t.http().get('/api/reportes/vencimientos').set(auth()).expect(200)).body;
      expect(venc.lotes).toEqual([]);
    });
  });
});
