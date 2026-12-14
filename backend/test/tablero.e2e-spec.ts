import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

const hoy = () => new Date().toLocaleDateString('en-CA');

describe('Tablero del inicio: flujo de la caja actual y otros períodos', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN); // abre su caja
    cajero = (await t.crearUsuario('cajero-tab', ['nueva_venta'])).token; // abre su caja
    const p = await t.crearProducto({ existencia: 20, precio: 1000 });
    const vender = (body: object) => t.http().post('/api/ventas').set('Authorization', `Bearer ${cajero}`).send(body).expect(201);
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }] });
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 2 }], pago: { metodo: 'qr' } });
  });
  afterAll(() => t.cerrar());

  const get = (ruta: string, token = admin) => t.http().get(ruta).set('Authorization', `Bearer ${token}`);

  it('por defecto muestra el flujo de la caja abierta de quien consulta', async () => {
    const r = (await get('/api/tablero/ventas', cajero).expect(200)).body;
    expect(r.tipo).toBe('caja');
    expect(r.cajas).toHaveLength(1);
    expect(r.resumen).toMatchObject({ total: '30.00', ventas: 2, ticketPromedio: '15.00' });
    expect(r.agrupado).toBe('hora');
    expect(r.porPago.find((p: { metodo: string }) => p.metodo === 'qr')).toMatchObject({ total: '20.00', ventas: 1 });
    expect(r.tendencia).toHaveLength(7);
    expect(r.tendencia.at(-1)).toMatchObject({ dia: hoy(), total: '30.00' });

    // El admin tiene su propia caja abierta (sin ventas): ve la suya.
    expect((await get('/api/tablero/ventas').expect(200)).body.resumen.ventas).toBe(0);
  });

  it('con permiso de ventas se elige otro período (todas las cajas); el vendedor sigue viendo solo lo suyo', async () => {
    const r = (await get(`/api/tablero/ventas?alcance=periodo&desde=${hoy()}&hasta=${hoy()}`).expect(200)).body;
    expect(r.tipo).toBe('periodo');
    expect(r.resumen.ventas).toBe(2);
    const vendedor = (await get(`/api/tablero/ventas?alcance=periodo&desde=2020-01-01&hasta=${hoy()}`, cajero).expect(200)).body;
    expect(vendedor.tipo).toBe('caja');
    await get('/api/tablero/ventas?alcance=periodo').expect(400);
    await get(`/api/tablero/ventas?alcance=periodo&desde=${hoy()}&hasta=2020-01-01`).expect(400);
  });

  it('un período largo se agrupa por día', async () => {
    const r = (await get(`/api/tablero/ventas?alcance=periodo&desde=2026-01-01&hasta=2026-01-31`).expect(200)).body;
    expect(r.agrupado).toBe('dia');
    expect(r.serie).toHaveLength(31);
  });
});
