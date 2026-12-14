import { crearAppDePrueba, CLAVE_ADMIN, diasDesdeHoy, type AppDePrueba } from './utils/app-de-prueba.js';

// Reglas del dinero y del stock: lo que más duele si falla en una farmacia.
describe('Ventas', () => {
  let t: AppDePrueba;
  let admin: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const vender = (body: object, token = admin) => t.http().post('/api/ventas').set('Authorization', `Bearer ${token}`).send(body);
  const anular = (id: number, descripcion = 'Trajo la caja sin abrir', extra: object = {}, token = admin) =>
    t
      .http()
      .post(`/api/ventas/${id}/anular`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tipo: 'Devolución del cliente', descripcion, ...extra });
  const prod = (productoId: number, cantidad: number, descuento?: string) => ({ tipo: 'producto', productoId, cantidad, descuento });
  const ordenar = (a: number, b: number) => a - b;

  describe('registrar', () => {
    it('descuenta el stock del lote y del producto, y calcula el total con el precio de la base', async () => {
      const p1 = await t.crearProducto({ existencia: 10, precio: 850 }); // Bs 8.50
      const p2 = await t.crearProducto({ existencia: 5, precio: 1200 }); // Bs 12.00

      const res = await vender({ items: [prod(p1.loteId, 2, '1.00'), prod(p2.loteId, 1)], importeRecibido: '50' }).expect(201);

      // 2 x 8.50 - 1.00 + 12.00 = 28.00
      expect(res.body.total).toBe('28.00');
      expect(res.body.cambio).toBe('22.00');
      expect(res.body.pago).toEqual({ metodo: 'efectivo', efectivo: '28.00', qr: '0.00' });
      expect(res.body.cliente.id).toBe(1); // "Público general" por defecto
      expect(await t.stockLote(p1.loteId)).toBe(8);
      expect(await t.stock(p1.id)).toBe(8);
      expect(await t.stock(p2.id)).toBe(4);
    });

    it('el stock extra del producto se vende junto con el inicial', async () => {
      const p = await t.crearProducto({ existencia: 15 });
      await t.crearLote(p.id, { existencia: 100 });
      await vender({ items: [prod(p.id, 5)] }).expect(201);
      expect(await t.stock(p.id)).toBe(110);
    });

    it('el buscador devuelve el stock y el precio de la unidad', async () => {
      await t.crearProducto({ existencia: 115, codigo: 'TAPSIN-1', precio: 850, unidadesPorTira: 10, precioTira: 8000 });
      const res = await t.http().get('/api/ventas/productos?q=TAPSIN-1').set('Authorization', `Bearer ${admin}`).expect(200);
      expect(res.body[0]).toMatchObject({ codigo: 'TAPSIN-1', existencia: 115, precio: '8.50', unidadesPorTira: 10, precioTira: '80.00' });
      expect(res.body[0].lotes).toBeUndefined();
    });

    it('si un lote no alcanza, no se guarda nada (ni el stock de los otros)', async () => {
      const conStock = await t.crearProducto({ existencia: 10 });
      const escaso = await t.crearProducto({ existencia: 2 });
      const antes = await t.prisma.venta.count();

      const res = await vender({ items: [prod(conStock.loteId, 3), prod(escaso.loteId, 5)] }).expect(409);

      expect(res.body.message).toContain('quedan 2');
      expect(await t.stock(conStock.id)).toBe(10);
      expect(await t.stock(escaso.id)).toBe(2);
      expect(await t.prisma.venta.count()).toBe(antes);
    });

    it('dos cajas venden las últimas unidades a la vez: solo una lo logra', async () => {
      const p = await t.crearProducto({ existencia: 9 });
      const [a, b] = await Promise.all([vender({ items: [prod(p.loteId, 6)] }), vender({ items: [prod(p.loteId, 6)] })]);
      expect([a.status, b.status].sort(ordenar)).toEqual([201, 409]);
      expect(await t.stock(p.id)).toBe(3);
    });

    it('vende por unidad y descuenta el stock del producto', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      await vender({ items: [prod(p.id, 1)] }).expect(201);
      expect(await t.stock(p.id)).toBe(9);
    });

    it('si el precio cambió desde que se armó la venta, avisa en vez de cobrar otro monto', async () => {
      const p = await t.crearProducto({ existencia: 10, precio: 500 });
      await t.prisma.producto.update({ where: { id: p.id }, data: { precioCentavos: 700 } });
      const res = await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1, precioEsperado: '5.00' }] }).expect(409);
      expect(res.body).toMatchObject({ codigo: 'PRECIO_CAMBIO' });
      expect(res.body.message).toContain('7.00');
      expect(await t.stock(p.id)).toBe(10);
      await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1, precioEsperado: '7.00' }] }).expect(201);
    });

    it('rechaza descuento mayor al importe de la línea y efectivo insuficiente', async () => {
      const p = await t.crearProducto({ existencia: 10, precio: 500 });
      await vender({ items: [prod(p.loteId, 1, '6.00')] }).expect(400);
      await vender({ items: [prod(p.loteId, 2)], importeRecibido: '9.99' }).expect(400);
      expect(await t.stock(p.id)).toBe(10);
    });

    it('rechaza el mismo producto repetido en dos líneas y datos no válidos', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      await vender({ items: [prod(p.loteId, 1), prod(p.loteId, 1)] }).expect(400);
      const vacia = await vender({ items: [] }).expect(400);
      expect(vacia.body.errores[0].campo).toBe('items');
      await vender({ items: [prod(p.loteId, 1.5)] }).expect(400);
    });
  });

  it('la caja registra un cliente nuevo sin el permiso "clientes"', async () => {
    const cajero = (await t.crearUsuario('cajera', ['nueva_venta'])).token;
    const res = await t.http().post('/api/ventas/clientes').set('Authorization', `Bearer ${cajero}`).send({ nombre: 'Enrique', telefono: '75620587' }).expect(201);
    expect(res.body).toMatchObject({ nombre: 'Enrique', telefono: '75620587' });
    await t.http().get('/api/clientes').set('Authorization', `Bearer ${cajero}`).expect(403);
  });

  describe('servicios y forma de pago', () => {
    it('cobra un servicio con el precio indicado, sin tocar stock', async () => {
      const servicio = await t.prisma.servicio.create({ data: { nombre: 'Inyectable', precioCentavos: 1000 } });
      const p = await t.crearProducto({ existencia: 10, precio: 500 });
      const res = await vender({
        items: [prod(p.loteId, 1), { tipo: 'servicio', servicioId: servicio.id, precio: '15.00' }],
      }).expect(201);
      expect(res.body.total).toBe('20.00');
      expect(res.body.detalles.map((d: { tipo: string; descripcion: string }) => [d.tipo, d.descripcion])).toEqual([
        ['producto', expect.stringContaining('Producto de prueba')],
        ['servicio', 'Inyectable'],
      ]);
      expect(await t.stock(p.id)).toBe(9);
    });

    it('pago por QR y pago mixto', async () => {
      const p = await t.crearProducto({ existencia: 10, precio: 1000 });
      const qr = await vender({ items: [prod(p.loteId, 2)], pago: { metodo: 'qr' } }).expect(201);
      expect(qr.body.pago).toEqual({ metodo: 'qr', efectivo: '0.00', qr: '20.00' });
      expect(qr.body.cambio).toBeNull();

      const mixto = await vender({ items: [prod(p.loteId, 3)], pago: { metodo: 'mixto', qr: '10' }, importeRecibido: '50' }).expect(201);
      expect(mixto.body.pago).toEqual({ metodo: 'mixto', efectivo: '20.00', qr: '10.00' });
      expect(mixto.body.cambio).toBe('30.00');
    });

    it('en pago mixto el QR debe ser menor al total', async () => {
      const p = await t.crearProducto({ existencia: 10, precio: 1000 });
      await vender({ items: [prod(p.loteId, 1)], pago: { metodo: 'mixto', qr: '10' } }).expect(400);
      await vender({ items: [prod(p.loteId, 1)], pago: { metodo: 'mixto', qr: '0' } }).expect(400);
    });
  });

  describe('anular', () => {
    it('devuelve las unidades al stock y deja de sumar en totales y reportes', async () => {
      const p = await t.crearProducto({ existencia: 20, precio: 1000 });
      await t.crearLote(p.id, { existencia: 50 });
      const venta = (await vender({ items: [prod(p.id, 4)] }).expect(201)).body;

      const hoy = diasDesdeHoy(0);
      const reporte = async () =>
        (await t.http().get(`/api/reportes/ventas?desde=${hoy}&hasta=${hoy}`).set('Authorization', `Bearer ${admin}`)).body;
      const antes = await reporte();

      const res = await anular(venta.id).expect(200);
      expect(res.body.anulacion).toMatchObject({ motivo: 'Devolución del cliente: Trajo la caja sin abrir', usuario: { nombre: 'Administrador' } });
      expect(await t.stock(p.id)).toBe(70);

      const despues = await reporte();
      expect(despues.resumen.ventas).toBe(antes.resumen.ventas - 1);
      expect(Number(despues.resumen.total)).toBeCloseTo(Number(antes.resumen.total) - 40, 2);
      expect(despues.resumen.anuladas).toBe(antes.resumen.anuladas + 1);

      const validas = (await t.http().get('/api/ventas?estado=validas').set('Authorization', `Bearer ${admin}`)).body;
      expect(validas.datos.map((v: { id: number }) => v.id)).not.toContain(venta.id);
    });

    it('si el producto volvió dañado, se anula sin devolverlo al inventario', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      const venta = (await vender({ items: [prod(p.loteId, 3)] }).expect(201)).body;
      const res = await anular(venta.id, 'El frasco llegó roto', { devolverStock: false }).expect(200);
      expect(res.body.anulacion.motivo).toBe('Devolución del cliente: El frasco llegó roto (no se devolvió al inventario)');
      expect(await t.stockLote(p.loteId)).toBe(7);
      expect(await t.stock(p.id)).toBe(7);
    });

    it('no se puede anular dos veces (ni a la vez): el stock vuelve una sola vez', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      const venta = (await vender({ items: [prod(p.loteId, 3)] }).expect(201)).body;
      const [a, b] = await Promise.all([anular(venta.id), anular(venta.id)]);
      expect([a.status, b.status].sort(ordenar)).toEqual([200, 409]);
      expect(await t.stock(p.id)).toBe(10);
      await anular(venta.id).expect(409);
    });

    it('exige un motivo de la lista y una descripción; venta inexistente da 404', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      const venta = (await vender({ items: [prod(p.loteId, 1)] }).expect(201)).body;
      const corta = await anular(venta.id, 'no').expect(400);
      expect(corta.body.errores[0].campo).toBe('descripcion');
      const sinTipo = await anular(venta.id, 'Descripción válida', { tipo: 'Porque sí' }).expect(400);
      expect(sinTipo.body.errores[0].campo).toBe('tipo');
      expect(await t.stock(p.id)).toBe(9);
      await anular(999999).expect(404);
    });

    it('el ticket de una venta anulada se sigue pudiendo reimprimir', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      const venta = (await vender({ items: [prod(p.loteId, 1)], pago: { metodo: 'qr' } }).expect(201)).body;
      await anular(venta.id).expect(200);
      const pdf = await t.http().get(`/api/ventas/${venta.id}/ticket`).set('Authorization', `Bearer ${admin}`).expect(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
    });
  });
});
