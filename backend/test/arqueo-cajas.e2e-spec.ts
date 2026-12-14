import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

const hoy = () => new Date().toLocaleDateString('en-CA');

// El arqueo se puede ver por caja (todo por el id de la caja). El administrador ve todo el día;
// los demás (aunque tengan el permiso "arqueo") solo sus propias cajas.
describe('Arqueo por caja', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajera: { id: number; token: string };
  let otra: { id: number; token: string };
  let productoId: number;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajera = await t.crearUsuario('cajera-arq', ['nueva_venta', 'arqueo']); // caja abierta con fondo 0
    otra = await t.crearUsuario('otra-arq', ['nueva_venta', 'arqueo']);
    productoId = (await t.crearProducto({ existencia: 50, precio: 1000 })).loteId;
  });
  afterAll(() => t.cerrar());

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const vender = (token: string, cantidad = 1) =>
    t.http().post('/api/ventas').set(auth(token)).send({ items: [{ tipo: 'producto', productoId, cantidad }] }).expect(201);
  const arqueo = (token: string, query = '') => t.http().get(`/api/caja/arqueo?fecha=${hoy()}${query}`).set(auth(token));
  const miCaja = async (token: string) => (await t.http().get('/api/caja/turno').set(auth(token)).expect(200)).body;

  it('al cerrar y abrir otra caja, el arqueo de la cajera empieza de cero', async () => {
    await vender(cajera.token, 2); // Bs 20 en la primera caja
    const primera = await miCaja(cajera.token);
    await t.http().post('/api/caja/turno/cerrar').set(auth(cajera.token)).send({ contado: '20' }).expect(200);
    await t.http().post('/api/caja/turno/abrir').set(auth(cajera.token)).send({ montoInicial: '300', montoInicialQr: '100' }).expect(201);

    const a = (await arqueo(cajera.token).expect(200)).body;
    expect(a.caja.id).not.toBe(primera.id);
    expect(a.caja.ultimoTicket).toBeNull();
    expect((await miCaja(cajera.token)).fondoInicialTotal).toBe('400.00');
    expect(a.resumen.ingresos.fondo.total).toBe('400.00');
    await t.http().get(`/api/caja/turnos/${a.caja.id}/ticket`).set(auth(cajera.token)).expect(200).expect('Content-Type', /pdf/);
    expect(a).toMatchObject({ ventas: 0, total: '0.00', efectivoEnCaja: '300.00', qrEnCuenta: '100.00' });

    // Puede ver su caja anterior por su id.
    const anterior = (await arqueo(cajera.token, `&turnoId=${primera.id}`).expect(200)).body;
    expect(anterior).toMatchObject({ ventas: 1, total: '20.00', efectivoEnCaja: '20.00' });
  });

  it('una cajera no ve montos de otra caja (ni el día completo)', async () => {
    await vender(otra.token, 5); // Bs 50 de la otra cajera
    const deOtra = await miCaja(otra.token);
    await arqueo(cajera.token, `&turnoId=${deOtra.id}`).expect(403);
    // Sin elegir caja, ve la suya (no se mezclan las ventas de la otra).
    expect((await arqueo(cajera.token).expect(200)).body.total).toBe('0.00');
    // La lista de cajas del día solo trae las suyas.
    const cajas = (await t.http().get(`/api/caja/turnos?fecha=${hoy()}`).set(auth(cajera.token)).expect(200)).body as { usuario: { id: number } }[];
    expect(cajas.every((c) => c.usuario.id === cajera.id)).toBe(true);
    await t.http().get(`/api/caja/turnos/${deOtra.id}/ticket`).set(auth(cajera.token)).expect(403);
  });

  it('el administrador ve todo el día por defecto, o una caja si la elige', async () => {
    const dia = (await arqueo(admin).expect(200)).body;
    expect(dia.caja).toBeNull();
    expect(dia.total).toBe('70.00');
    const deOtra = await miCaja(otra.token);
    const una = (await arqueo(admin, `&turnoId=${deOtra.id}`).expect(200)).body;
    expect(una.caja.ultimoTicket).toBeGreaterThan(0);
    expect(una).toMatchObject({ total: '50.00', caja: { id: deOtra.id, usuario: { id: otra.id } } });
  });

  it('cada monto abre su detalle (solo consulta), con las mismas reglas de caja', async () => {
    const deOtra = await miCaja(otra.token);
    const productos = (await arqueo(admin, `&turnoId=${deOtra.id}`).expect(200)) && (await t.http().get(`/api/caja/arqueo/detalle?fecha=${hoy()}&turnoId=${deOtra.id}&tipo=productos`).set(auth(admin)).expect(200)).body;
    expect(productos.filas).toHaveLength(1);
    expect(productos.filas[0].slice(1)).toEqual(['5', '50.00']);
    expect(productos.total).toBe('50.00');
    const ventas = (await t.http().get(`/api/caja/arqueo/detalle?fecha=${hoy()}&turnoId=${deOtra.id}&tipo=ventas`).set(auth(admin)).expect(200)).body;
    expect(ventas.filas).toHaveLength(1);
    // La cajera no puede ver el detalle de otra caja.
    await t.http().get(`/api/caja/arqueo/detalle?fecha=${hoy()}&turnoId=${deOtra.id}&tipo=ventas`).set(auth(cajera.token)).expect(403);
    await t.http().get(`/api/caja/arqueo/detalle?fecha=${hoy()}&tipo=inventado`).set(auth(admin)).expect(400);
  });
});
