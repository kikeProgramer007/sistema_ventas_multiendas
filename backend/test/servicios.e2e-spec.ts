import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

describe('Servicios (ícono y orden en la caja)', () => {
  let t: AppDePrueba;
  let admin: string;
  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const auth = () => ({ Authorization: `Bearer ${admin}` });
  const crear = (body: object) => t.http().post('/api/servicios').set(auth()).send(body);

  it('guarda el ícono elegido; sin ícono usa el botiquín y rechaza los que no son de la lista', async () => {
    const s = (await crear({ nombre: 'Toma de glucosa', precio: '10', icono: 'tint' }).expect(201)).body;
    expect(s).toMatchObject({ nombre: 'Toma de glucosa', precio: '10.00', icono: 'tint' });
    expect((await crear({ nombre: 'Sin ícono', precio: '5' }).expect(201)).body.icono).toBe('medkit');
    await crear({ nombre: 'Malo', precio: '5', icono: 'rocket' }).expect(400);
    const editado = (await t.http().patch(`/api/servicios/${s.id}`).set(auth()).send({ nombre: 'Toma de glucosa', precio: '12', icono: 'flask' }).expect(200)).body;
    expect(editado.icono).toBe('flask');
  });

  it('lista primero los más vendidos del mes', async () => {
    const raro = (await crear({ nombre: 'AAA servicio poco usado', precio: '1' }).expect(201)).body;
    const popular = (await crear({ nombre: 'ZZZ servicio popular', precio: '1' }).expect(201)).body;
    await t.http().post('/api/ventas').set(auth()).send({ items: [{ tipo: 'servicio', servicioId: popular.id, precio: '1', cantidad: 3 }], pago: { metodo: 'qr' } }).expect(201);
    const lista = (await t.http().get('/api/servicios').set(auth()).expect(200)).body as { id: number; vendidosMes: number }[];
    expect(lista[0]).toMatchObject({ id: popular.id, vendidosMes: 3 });
    expect(lista.findIndex((s) => s.id === popular.id)).toBeLessThan(lista.findIndex((s) => s.id === raro.id));
  });
});
