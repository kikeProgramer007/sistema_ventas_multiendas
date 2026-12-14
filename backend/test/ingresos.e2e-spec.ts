import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

const hoy = () => new Date().toLocaleDateString('en-CA');

describe('Otros ingresos y ticket de caja', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;
  let sinPermiso: string;
  let categoriaId: number;
  let categoriaGasto: number;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajero = (await t.crearUsuario('cajero-ing', ['nueva_venta', 'ingresos', 'gastos'])).token; // caja abierta con fondo 0
    sinPermiso = (await t.crearUsuario('solo-venta-ing', ['nueva_venta'])).token;
    const p = await t.crearProducto({ existencia: 10, precio: 1000 });
    await t.http().post('/api/ventas').set('Authorization', `Bearer ${cajero}`).send({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }] }).expect(201);
    const categorias = (await t.http().get('/api/categorias-ingreso').set('Authorization', `Bearer ${cajero}`).expect(200)).body;
    expect(categorias.length).toBeGreaterThanOrEqual(5);
    categoriaId = categorias[0].id;
    categoriaGasto = (await t.http().get('/api/categorias-gasto').set('Authorization', `Bearer ${cajero}`).expect(200)).body[0].id;
  });
  afterAll(() => t.cerrar());

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const ingresar = (body: object, token = cajero) => t.http().post('/api/ingresos').set(auth(token)).send({ categoriaId, descripcion: 'Reposición de cambio', ...body });
  const caja = async (token = cajero) => (await t.http().get('/api/caja/turno').set(auth(token)).expect(200)).body;

  it('un ingreso en efectivo entra a la caja: sube el efectivo esperado', async () => {
    expect((await caja()).esperado).toBe('10.00');
    const i = (await ingresar({ monto: '20', metodo: 'efectivo' }).expect(201)).body;
    expect(i).toMatchObject({ monto: '20.00', metodo: 'efectivo', aCaja: true, anulado: false });
    const c = await caja();
    expect(c.esperado).toBe('30.00');
    expect(c.otrosIngresos).toEqual({ cantidad: 1, total: '20.00' });
    // Con ese efectivo ahora alcanza para un gasto mayor a lo vendido
    await t.http().post('/api/gastos').set(auth(cajero)).send({ categoriaId: categoriaGasto, descripcion: 'Bolsas', monto: '15', metodo: 'efectivo' }).expect(201);
    expect((await caja()).esperado).toBe('15.00');
  });

  it('por QR no toca el cajón; sin caja abierta no se registra efectivo', async () => {
    const qr = (await ingresar({ monto: '7.50', metodo: 'qr' }).expect(201)).body;
    expect(qr.aCaja).toBe(false);
    expect((await caja()).esperado).toBe('15.00');
    await t.http().post('/api/caja/turno/cerrar').set(auth()).send({ contado: '0' }).expect(200);
    const r = await ingresar({ monto: '5', metodo: 'efectivo' }, admin).expect(409);
    expect(r.body.codigo).toBe('CAJA_CERRADA');
    await ingresar({ monto: '100', metodo: 'qr', descripcion: 'Aporte del dueño' }, admin).expect(201);
  });

  it('filtra, totaliza y exporta', async () => {
    const todos = (await t.http().get('/api/ingresos').set(auth()).expect(200)).body;
    expect(todos.total).toBe(3);
    expect(todos.totalIngresado).toBe('127.50');
    expect(todos.porMetodo).toEqual({ efectivo: '20.00', qr: '107.50' });
    expect((await t.http().get('/api/ingresos?metodos=qr&q=dueño').set(auth()).expect(200)).body.total).toBe(1);
    const pdf = await t.http().get(`/api/ingresos/exportar?formato=pdf&desde=${hoy()}&hasta=${hoy()}`).set(auth()).buffer(true).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    await t.http().get('/api/catalogos/exportar/categorias-ingreso?formato=excel').set(auth()).expect(200);
  });

  it('el arqueo del día suma los otros ingresos', async () => {
    const a = (await t.http().get(`/api/caja/arqueo?fecha=${hoy()}`).set(auth()).expect(200)).body;
    expect(a.otrosIngresos).toEqual({ cantidad: 3, total: '127.50', efectivo: '20.00' });
    expect(a.resumen.ingresos.otros).toEqual({ total: '127.50', efectivo: '20.00', qr: '107.50' });
    expect(a.efectivoEnCaja).toBe('15.00'); // fondos 0 + ventas 10 + ingreso 20 − gasto 15
    expect(a.resumen.saldo.cuentas).toBe('107.50');
  });

  it('ticket de caja: estado actual sin cerrar, y comprobante al cerrar', async () => {
    const { id } = await caja();
    const abierta = await t.http().get(`/api/caja/turnos/${id}/ticket`).set(auth(cajero)).buffer(true).expect(200);
    expect(abierta.headers['content-type']).toBe('application/pdf');
    await t.http().get(`/api/caja/turnos/${id}/ticket`).set(auth(sinPermiso)).expect(403);
    const cerrada = (await t.http().post('/api/caja/turno/cerrar').set(auth(cajero)).send({ contado: '14' }).expect(200)).body;
    expect(cerrada).toMatchObject({ esperado: '15.00', contado: '14.00', diferencia: '-1.00' });
    await t.http().get(`/api/caja/turnos/${id}/ticket`).set(auth()).buffer(true).expect(200);
  });

  it('anular: solo el administrador; no se anula si el efectivo ya no está en la caja abierta', async () => {
    const otro = (await t.crearUsuario('cajero-ing2', ['nueva_venta', 'ingresos', 'gastos'])).token;
    const i = (await ingresar({ monto: '10', metodo: 'efectivo' }, otro).expect(201)).body;
    await t.http().post('/api/gastos').set(auth(otro)).send({ categoriaId: categoriaGasto, descripcion: 'Pasaje', monto: '8', metodo: 'efectivo' }).expect(201);
    const motivo = { tipo: 'Registrado dos veces', descripcion: 'Se cargó dos veces el cambio' };
    await t.http().post(`/api/ingresos/${i.id}/anular`).set(auth(otro)).send(motivo).expect(403);
    const r = await t.http().post(`/api/ingresos/${i.id}/anular`).set(auth()).send(motivo).expect(409);
    expect(r.body.codigo).toBe('SIN_EFECTIVO');
    const qr = (await ingresar({ monto: '3', metodo: 'qr' }, otro).expect(201)).body;
    expect((await t.http().post(`/api/ingresos/${qr.id}/anular`).set(auth()).send(motivo).expect(200)).body).toMatchObject({ anulado: true, anuladoPor: 'Administrador' });
    await t.http().post(`/api/ingresos/${qr.id}/anular`).set(auth()).send(motivo).expect(409);
  });

  it('sin el permiso "ingresos" no se ve ni se registra', async () => {
    await t.http().get('/api/ingresos').set(auth(sinPermiso)).expect(403);
    await ingresar({ monto: '1', metodo: 'qr' }, sinPermiso).expect(403);
    await t.http().post('/api/categorias-ingreso').set(auth(sinPermiso)).send({ nombre: 'X' }).expect(403);
  });

  it('permite crear categorías y evita nombres repetidos al crear y editar', async () => {
    const ruta = '/api/categorias-ingreso';
    const { body } = await t.http().post(ruta).set(auth(cajero)).send({ nombre: 'Comisión recibida' }).expect(201);
    await t.http().post(ruta).set(auth(cajero)).send({ nombre: ' comision  RECIBIDA ' }).expect(409);
    await t.http().patch(`${ruta}/${body.id}`).set(auth(cajero)).send({ nombre: 'Otros' }).expect(409);
    expect((await t.http().post('/api/categorias-ingreso').set(auth(cajero)).send({ nombre: 'Alquiler de vitrina' }).expect(201)).body.nombre).toBe('Alquiler de vitrina');
  });

  it('mixto: la parte en efectivo entra al cajón y la de QR a la cuenta QR', async () => {
    // Una prueba anterior cerró la caja del cajero: abre otra.
    await t.http().post('/api/caja/turno/abrir').set(auth(cajero)).send({ montoInicial: '0' });
    const antes = await caja();
    const i = (await ingresar({ monto: '10.00', metodo: 'mixto', montoQr: '4.00' }).expect(201)).body;
    expect(i).toMatchObject({ metodo: 'mixto', montoEfectivo: '6.00', montoQr: '4.00', aCaja: true });
    const despues = await caja();
    expect(Number(despues.esperado)).toBeCloseTo(Number(antes.esperado) + 6);
    expect(Number(despues.cuentaQr.otrosIngresos)).toBeCloseTo(Number(antes.cuentaQr.otrosIngresos) + 4);
  });
});
