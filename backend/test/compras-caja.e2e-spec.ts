import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

const hoy = () => new Date().toLocaleDateString('en-CA');

// Configuración > Control de caja habilita el switch "Descontar de caja" de cada compra.
describe('Compras pagadas con la caja', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;
  let productoId: number;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajero = (await t.crearUsuario('cajero-compras', ['nueva_venta', 'compras'])).token; // caja abierta con fondo 0
    const p = await t.crearProducto({ existencia: 10, precio: 1000 });
    productoId = p.id;
    // Vende Bs 10 en efectivo: la caja del cajero tiene Bs 10.
    await t.http().post('/api/ventas').set(auth(cajero)).send({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }] }).expect(201);
  });
  afterAll(() => t.cerrar());

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const comprar = (costo: string, pago: object, token = cajero) =>
    t.http().post('/api/compras').set(auth(token)).send({ items: [{ productoId, cantidad: 1, costo }], ...pago });
  const caja = async (token = cajero) => (await t.http().get('/api/caja/turno').set(auth(token)).expect(200)).body;
  const configurar = async (comprasDescuentanCaja: boolean) => {
    const base = (await t.http().get('/api/configuracion').set(auth()).expect(200)).body;
    const r = (await t.http().put('/api/configuracion').set(auth()).send({ ...base, comprasDescuentanCaja }).expect(200)).body;
    expect(r.comprasDescuentanCaja).toBe(comprasDescuentanCaja);
  };

  it('apagado (por defecto): la compra guarda la forma de pago pero no toca la caja', async () => {
    expect((await t.http().get('/api/configuracion').set(auth()).expect(200)).body.comprasDescuentanCaja).toBe(false);
    const c = (await comprar('5.00', { metodoPago: 'efectivo' }).expect(201)).body;
    expect(c.pago).toEqual({ metodo: 'efectivo', efectivo: '5.00', qr: '0.00', deCaja: false });
    expect((await caja()).esperado).toBe('10.00');
  });

  let compraDeCaja: number;
  it('con la opción deshabilitada, marcar "Descontar de caja" no hace nada', async () => {
    const c = (await comprar('1.00', { metodoPago: 'efectivo', descontarDeCaja: true }).expect(201)).body;
    expect(c.pago.deCaja).toBe(false);
    expect((await caja()).esperado).toBe('10.00');
  });

  it('habilitada: solo descuenta la compra que marca "Descontar de caja"', async () => {
    await configurar(true);
    const sinMarcar = (await comprar('1.00', { metodoPago: 'efectivo' }).expect(201)).body;
    expect(sinMarcar.pago.deCaja).toBe(false);
    expect((await caja()).esperado).toBe('10.00');
    const c = (await comprar('4.00', { metodoPago: 'efectivo', descontarDeCaja: true }).expect(201)).body;
    compraDeCaja = c.id;
    expect(c.pago).toEqual({ metodo: 'efectivo', efectivo: '4.00', qr: '0.00', deCaja: true });
    const turno = await caja();
    expect(turno.esperado).toBe('6.00');
    expect(turno.compras).toEqual({ cantidad: 1, total: '4.00', qr: '0.00' });
  });

  it('mixto: solo la parte en efectivo sale de la caja', async () => {
    const c = (await comprar('5.00', { metodoPago: 'mixto', pagoEfectivo: '2.00', descontarDeCaja: true }).expect(201)).body;
    expect(c.pago).toEqual({ metodo: 'mixto', efectivo: '2.00', qr: '3.00', deCaja: true });
    expect((await caja()).esperado).toBe('4.00');
    // El efectivo del mixto debe ser mayor a 0 y menor al total.
    await comprar('5.00', { metodoPago: 'mixto', pagoEfectivo: '5.00' }).expect(400);
    await comprar('5.00', { metodoPago: 'mixto' }).expect(400);
    // Solo existen efectivo, QR y mixto.
    await comprar('5.00', { metodoPago: 'transferencia' }).expect(400);
  });

  it('no deja pagar más efectivo del que hay en la caja; por QR sale de la cuenta QR, no del cajón', async () => {
    const r = await comprar('50.00', { metodoPago: 'efectivo', descontarDeCaja: true }).expect(409);
    expect(r.body.codigo).toBe('SIN_EFECTIVO');
    const qr = (await comprar('50.00', { metodoPago: 'qr', descontarDeCaja: true }).expect(201)).body;
    expect(qr.pago.deCaja).toBe(true);
    const turno = await caja();
    expect(turno.esperado).toBe('4.00');
    // Cuenta QR (referencia): mixto 3.00 + QR 50.00 salieron de la cuenta.
    expect(turno.cuentaQr).toMatchObject({ inicial: '0.00', compras: '53.00', esperado: '-53.00' });
  });

  it('sin caja abierta pide abrirla para pagar en efectivo (por QR sí deja)', async () => {
    await t.http().post('/api/caja/turno/cerrar').set(auth()).send({ contado: '0' }).expect(200);
    const r = await comprar('1.00', { metodoPago: 'efectivo', descontarDeCaja: true }, admin).expect(409);
    expect(r.body.codigo).toBe('CAJA_CERRADA');
    // Sin marcar el switch no pide caja.
    await comprar('1.00', { metodoPago: 'efectivo' }, admin).expect(201);
    await comprar('1.00', { metodoPago: 'qr' }, admin).expect(201);
  });

  it('el arqueo del día resta las compras pagadas de la caja', async () => {
    const a = (await t.http().get(`/api/caja/arqueo?fecha=${hoy()}`).set(auth()).expect(200)).body;
    expect(a.comprasCaja).toEqual({ cantidad: 3, total: '6.00', qr: '53.00' });
    expect(a.resumen.egresos.compras).toEqual({ cantidad: 3, total: '59.00', efectivo: '6.00', qr: '53.00' });
    expect(a.efectivoEnCaja).toBe('4.00');
    expect(a.qrEnCuenta).toBe('-53.00');
  });

  it('anular una compra pagada de la caja devuelve el efectivo', async () => {
    await t.http().post(`/api/compras/${compraDeCaja}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Cargada dos veces' }).expect(200);
    const turno = await caja();
    expect(turno.esperado).toBe('8.00');
    expect(turno.compras).toEqual({ cantidad: 2, total: '2.00', qr: '53.00' });
  });

  it('QR esperado al cerrar: saldo QR al abrir + cobrado por QR − salidas por QR', async () => {
    // El admin cerró su caja en una prueba anterior: abre otra con fondo en efectivo y saldo QR.
    const abierta = (await t.http().post('/api/caja/turno/abrir').set(auth()).send({ montoInicial: '100', montoInicialQr: '500' }).expect(201)).body;
    expect(abierta.cuentaQr).toMatchObject({ inicial: '500.00', esperado: '500.00' });
    await t.http().post('/api/ventas').set(auth()).send({ items: [{ tipo: 'producto', productoId, cantidad: 2 }], pago: { metodo: 'qr' } }).expect(201);
    await comprar('30.00', { metodoPago: 'qr', descontarDeCaja: true }, admin).expect(201);
    expect((await caja(admin)).cuentaQr).toMatchObject({ inicial: '500.00', ventas: '20.00', compras: '30.00', esperado: '490.00' });
    const cerrada = (await t.http().post('/api/caja/turno/cerrar').set(auth()).send({ contado: '100' }).expect(200)).body;
    expect(cerrada.cuentaQr.esperado).toBe('490.00');
    expect(cerrada.diferencia).toBe('0.00');
  });

  it('al deshabilitarlo, aunque se marque el switch las compras ya no piden caja', async () => {
    await configurar(false);
    const c = (await comprar('1.00', { metodoPago: 'efectivo', descontarDeCaja: true }, admin).expect(201)).body;
    expect(c.pago.deCaja).toBe(false);
  });
});
