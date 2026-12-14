import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

// Venta por tira (además de la unidad) y turnos de caja (apertura y cierre).
describe('Venta por tira y turnos de caja', () => {
  let t: AppDePrueba;
  let admin: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const vender = (items: object[], token = admin, extra: object = {}) => t.http().post('/api/ventas').set(auth(token)).send({ items, ...extra });

  describe('venta por tira', () => {
    let productoId: number;

    beforeAll(async () => {
      // Tableta a Bs 1.20 y tira de 10 a Bs 10.00. Hay 50 unidades. Compra Bs 0.60 c/u.
      const r = await t.http().post('/api/productos').set(auth()).send({
        codigo: 'TIRA-1', descripcion: 'Paracetamol 500', precio: '1.20', precioCompra: '0.60',
        unidadesPorTira: 10, precioTira: '10.00',
        ...t.catalogo,
      }).expect(201);
      productoId = r.body.id;
      expect(r.body).toMatchObject({ existencia: 0, unidadesPorTira: 10, precioTira: '10.00', precio: '1.20' });
      await t.crearLote(productoId, { existencia: 50, costo: 60 });
    });

    it('vende tiras y unidades con su precio y costo', async () => {
      const r = await vender([
        { tipo: 'producto', productoId, cantidad: 2, porTira: true, precioEsperado: '10.00' },
        { tipo: 'producto', productoId, cantidad: 3, precioEsperado: '1.20' },
      ]).expect(201);
      expect(r.body.total).toBe('23.60');
      expect(r.body.detalles.map((d: { porTira: boolean; descripcion: string }) => [d.porTira, d.descripcion])).toEqual([
        [true, expect.stringContaining('tira x10')],
        [false, expect.stringContaining('Paracetamol 500')],
      ]);
      expect(await t.stock(productoId)).toBe(27);

      const hoy = new Date().toLocaleDateString('en-CA');
      const a = (await t.http().get(`/api/caja/arqueo?fecha=${hoy}`).set(auth()).expect(200)).body;
      expect(a).toMatchObject({ unidades: 23, costo: '13.80', gananciaProductos: '9.80' });

      await t.http().post(`/api/ventas/${r.body.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Prueba de anulación' }).expect(200);
      expect(await t.stock(productoId)).toBe(50);
    });

    it('no deja vender más tiras de las que alcanzan en unidades', async () => {
      const r = await vender([{ tipo: 'producto', productoId, cantidad: 6, porTira: true }]).expect(409);
      expect(r.body.message).toContain('quedan 50 unidades');
    });

    it('un producto sin tira no se vende por tira', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      await vender([{ tipo: 'producto', productoId: p.id, cantidad: 1, porTira: true }]).expect(400);
    });

    it('la compra suma unidades y actualiza el precio de compra', async () => {
      const c = await t.http().post('/api/compras').set(auth()).send({ items: [{ productoId, cantidad: 30, costo: '0.55' }] }).expect(201);
      expect(c.body.total).toBe('16.50');
      expect(c.body.items[0]).toMatchObject({ cantidad: 30, costo: '0.55' });
      expect(await t.stock(productoId)).toBe(80);
      const producto = (await t.http().get(`/api/productos/${productoId}`).set(auth()).expect(200)).body;
      expect(producto.precioCompra).toBe('0.55');
    });

    it('precio de tira sin unidades: error de validación', async () => {
      await t.http().post('/api/productos').set(auth()).send({ codigo: 'TIRA-X', descripcion: 'X', precio: '5', precioTira: '1', ...t.catalogo }).expect(400);
    });

    it('vende por frasco: el detalle lleva el nombre del empaque', async () => {
      const p = await t.http().post('/api/productos').set(auth()).send({
        codigo: 'FCO-1', descripcion: 'Vitamina C 500', precio: '1.50', unidadesPorTira: 30, precioTira: '40.00', empaque: 'FRASCO',
        ...t.catalogo,
      }).expect(201);
      expect(p.body).toMatchObject({ empaque: 'FRASCO', unidadesPorTira: 30 });
      await t.crearLote(p.body.id, { existencia: 60, costo: 0 });
      const r = await vender([{ tipo: 'producto', productoId: p.body.id, cantidad: 1, porTira: true, precioEsperado: '40.00' }]).expect(201);
      expect(r.body.detalles[0].descripcion).toBe('Vitamina C 500 (frasco x30)');
      expect(await t.stock(p.body.id)).toBe(30);
    });

    it('empaque fuera de la lista: error de validación', async () => {
      await t.http().post('/api/productos').set(auth()).send({
        codigo: 'CJ-1', descripcion: 'X', precio: '5', unidadesPorTira: 10, precioTira: '40', empaque: 'CAJA', ...t.catalogo,
      }).expect(400);
    });
  });

  describe('turnos de caja', () => {
    it('sin caja abierta no se puede vender', async () => {
      const u = await t.crearUsuario('sincaja', ['nueva_venta']);
      await t.http().post('/api/caja/turno/cerrar').set(auth(u.token)).send({ contado: '0' }).expect(200);
      const p = await t.crearProducto({ existencia: 5 });
      const r = await vender([{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }], u.token).expect(409);
      expect(r.body).toMatchObject({ codigo: 'CAJA_CERRADA' });
    });

    it('abre con fondo, vende, cierra y guarda esperado, contado y diferencia', async () => {
      const u = await t.crearUsuario('cajera', ['nueva_venta']);
      // crearUsuario ya abrió la caja con 0: se cierra y se abre con Bs 100 de fondo
      await t.http().post('/api/caja/turno/cerrar').set(auth(u.token)).send({ contado: '0' }).expect(200);
      await t.http().post('/api/caja/turno/abrir').set(auth(u.token)).send({ montoInicial: '100' }).expect(201);
      await t.http().post('/api/caja/turno/abrir').set(auth(u.token)).send({ montoInicial: '100' }).expect(409);

      const p = await t.crearProducto({ existencia: 20, precio: 1000 });
      await vender([{ tipo: 'producto', productoId: p.loteId, cantidad: 3 }], u.token).expect(201); // 30 efectivo
      await vender([{ tipo: 'producto', productoId: p.loteId, cantidad: 2 }], u.token, { pago: { metodo: 'qr' } }).expect(201); // 20 QR
      const anulada = (await vender([{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }], u.token).expect(201)).body;
      await t.http().post(`/api/ventas/${anulada.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Error del cajero' }).expect(200);

      const actual = (await t.http().get('/api/caja/turno').set(auth(u.token)).expect(200)).body;
      expect(actual).toMatchObject({ abierta: true, montoInicial: '100.00', ventas: 2, efectivo: '30.00', qr: '20.00', esperado: '130.00', anuladas: { cantidad: 1 } });

      const mias = (await t.http().get('/api/ventas/mias').set(auth(u.token)).expect(200)).body;
      expect(mias).toHaveLength(3);

      const cierre = (await t.http().post('/api/caja/turno/cerrar').set(auth(u.token)).send({ contado: '125.50', observacion: 'Faltó cambio' }).expect(200)).body;
      expect(cierre).toMatchObject({ abierta: false, esperado: '130.00', esperadoTotal: '150.00', contado: '125.50', diferencia: '-4.50' });
      await t.http().get('/api/caja/turno').set(auth(u.token)).expect(200).expect((r) => expect(r.body).toEqual({}));
      await t.http().post('/api/caja/turno/cerrar').set(auth(u.token)).send({ contado: '1' }).expect(409);

      // El administrador ve los cierres del día y el PDF
      const hoy = new Date().toLocaleDateString('en-CA');
      const turnos = (await t.http().get(`/api/caja/turnos?fecha=${hoy}`).set(auth()).expect(200)).body;
      expect(turnos.find((x: { id: number }) => x.id === cierre.id)).toMatchObject({ diferencia: '-4.50', usuario: { nombre: 'cajera' } });
      await t.http().get(`/api/caja/turnos/${cierre.id}/pdf`).set(auth()).expect(200).expect('Content-Type', 'application/pdf');

      // Otro vendedor no puede ver la caja de la cajera
      const otro = await t.crearUsuario('otro', ['nueva_venta']);
      await t.http().get(`/api/caja/turnos/${cierre.id}/pdf`).set(auth(otro.token)).expect(403);
      await t.http().get(`/api/caja/turnos?fecha=${hoy}`).set(auth(otro.token)).expect(403);
    });
  });
});
