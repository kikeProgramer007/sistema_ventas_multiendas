import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

const hoy = () => new Date().toLocaleDateString('en-CA');

describe('Gastos', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;
  let sinPermiso: string;
  let categoriaId: number;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajero = (await t.crearUsuario('cajero-gas', ['nueva_venta', 'gastos'])).token; // caja abierta con fondo 0
    sinPermiso = (await t.crearUsuario('solo-venta-gas', ['nueva_venta'])).token;
    const p = await t.crearProducto({ existencia: 10, precio: 1000 });
    await t.http().post('/api/ventas').set('Authorization', `Bearer ${cajero}`).send({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }] }).expect(201);
    const categorias = (await t.http().get('/api/categorias-gasto').set('Authorization', `Bearer ${cajero}`).expect(200)).body;
    expect(categorias.length).toBeGreaterThanOrEqual(8);
    categoriaId = categorias[0].id;
  });
  afterAll(() => t.cerrar());

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const gastar = (body: object, token = cajero) => t.http().post('/api/gastos').set(auth(token)).send({ categoriaId, descripcion: 'Bolsas plásticas', ...body });
  const caja = async (token = cajero) => (await t.http().get('/api/caja/turno').set(auth(token)).expect(200)).body;

  it('un gasto en efectivo sale de la caja: baja el efectivo esperado', async () => {
    expect((await caja()).esperado).toBe('10.00');
    const g = (await gastar({ monto: '3.50', metodo: 'efectivo' }).expect(201)).body;
    expect(g).toMatchObject({ monto: '3.50', metodo: 'efectivo', deCaja: true, anulado: false });
    const c = await caja();
    expect(c.esperado).toBe('6.50');
    expect(c.gastos).toEqual({ cantidad: 1, total: '3.50' });
  });

  it('no deja gastar más efectivo del que hay en la caja; por QR no toca la caja', async () => {
    const r = await gastar({ monto: '50', metodo: 'efectivo' }).expect(409);
    expect(r.body.codigo).toBe('SIN_EFECTIVO');
    const qr = (await gastar({ monto: '50', metodo: 'qr' }).expect(201)).body;
    expect(qr.deCaja).toBe(false);
    expect((await caja()).esperado).toBe('6.50');
  });

  it('sin caja abierta no se puede gastar en efectivo (sí por QR)', async () => {
    // El admin no vendió: cierra su caja para la prueba
    await t.http().post('/api/caja/turno/cerrar').set(auth()).send({ contado: '0' }).expect(200);
    const r = await gastar({ monto: '5', metodo: 'efectivo' }, admin).expect(409);
    expect(r.body.codigo).toBe('CAJA_CERRADA');
    await gastar({ monto: '120', metodo: 'qr', descripcion: 'Pago de luz' }, admin).expect(201);
    await gastar({ monto: '1', metodo: 'transferencia' }, admin).expect(400);
  });

  it('filtra, totaliza y exporta', async () => {
    const todos = (await t.http().get('/api/gastos').set(auth()).expect(200)).body;
    expect(todos.total).toBe(3);
    expect(todos.totalGastado).toBe('173.50');
    expect(todos.porMetodo).toEqual({ efectivo: '3.50', qr: '170.00' });
    const porQr = (await t.http().get('/api/gastos?metodos=qr').set(auth()).expect(200)).body;
    expect(porQr.total).toBe(2);
    expect((await t.http().get(`/api/gastos?categoriaIds=${categoriaId}&q=luz`).set(auth()).expect(200)).body.total).toBe(1);
    const pdf = await t.http().get(`/api/gastos/exportar?formato=pdf&desde=${hoy()}&hasta=${hoy()}`).set(auth()).buffer(true).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    await t.http().get('/api/catalogos/exportar/categorias-gasto?formato=excel').set(auth()).expect(200);
  });

  it('el arqueo del día descuenta los gastos', async () => {
    const a = (await t.http().get(`/api/caja/arqueo?fecha=${hoy()}`).set(auth()).expect(200)).body;
    expect(a.gastos).toMatchObject({ cantidad: 3, total: '173.50', efectivo: '3.50', otros: '170.00' });
    expect(a.efectivoNeto).toBe('6.50');
    expect(Number(a.gananciaNeta)).toBeCloseTo(Number(a.ganancia) - 173.5, 2);
    // Resumen en árbol: ingresos (fondo + ventas), egresos (gastos por medio) y saldo.
    expect(a.resumen.egresos.gastos).toEqual({ total: '173.50', efectivo: '3.50', qr: '170.00' });
    expect(a.resumen.ingresos.ventas).toMatchObject({ total: '10.00', efectivo: '10.00', qr: '0.00' });
    expect(a.efectivoEnCaja).toBe(a.resumen.saldo.efectivo);
    expect(a.resumen.saldo.cuentas).toBe('-170.00');
  });

  it('anular: solo el administrador, con motivo; devuelve el efectivo a la caja', async () => {
    const { datos } = (await t.http().get('/api/gastos?metodos=efectivo').set(auth()).expect(200)).body;
    const id = datos[0].id;
    const motivo = { tipo: 'Registrado dos veces', descripcion: 'Se cargó dos veces la misma bolsa' };
    await t.http().post(`/api/gastos/${id}/anular`).set(auth(cajero)).send(motivo).expect(403);
    const anulado = (await t.http().post(`/api/gastos/${id}/anular`).set(auth()).send(motivo).expect(200)).body;
    expect(anulado).toMatchObject({ anulado: true, anuladoPor: 'Administrador', motivoAnulacion: 'Registrado dos veces: Se cargó dos veces la misma bolsa' });
    await t.http().post(`/api/gastos/${id}/anular`).set(auth()).send(motivo).expect(409);
    expect((await caja()).esperado).toBe('10.00');
  });

  it('sin el permiso "gastos" no se ve ni se registra', async () => {
    await t.http().get('/api/gastos').set(auth(sinPermiso)).expect(403);
    await gastar({ monto: '1', metodo: 'qr' }, sinPermiso).expect(403);
    await t.http().post('/api/categorias-gasto').set(auth(sinPermiso)).send({ nombre: 'X' }).expect(403);
    const nueva = (await t.http().post('/api/categorias-gasto').set(auth(cajero)).send({ nombre: 'Publicidad' }).expect(201)).body;
    expect(nueva.nombre).toBe('Publicidad');
  });

  it('mixto: la parte en efectivo sale del cajón y la de QR de la cuenta QR', async () => {
    const antes = await caja();
    const g = (await gastar({ monto: '5.00', metodo: 'mixto', montoQr: '3.00' }).expect(201)).body;
    expect(g).toMatchObject({ metodo: 'mixto', monto: '5.00', montoEfectivo: '2.00', montoQr: '3.00', deCaja: true });
    const despues = await caja();
    expect(Number(despues.esperado)).toBeCloseTo(Number(antes.esperado) - 2);
    expect(Number(despues.cuentaQr.gastos)).toBeCloseTo(Number(antes.cuentaQr.gastos) + 3);
    // Lo pagado por QR debe ser mayor a 0 y menor al total.
    await gastar({ monto: '5.00', metodo: 'mixto', montoQr: '5.00' }).expect(400);
    await gastar({ monto: '5.00', metodo: 'mixto' }).expect(400);
    await t.http().post(`/api/gastos/${g.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Prueba de mixto' }).expect(200);
  });
});
