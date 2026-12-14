import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

describe('Compartir acceso e identificación del servidor', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajero = (await t.crearUsuario('cajero-acceso', ['nueva_venta'])).token;
  });
  afterAll(() => t.cerrar());

  it('/api/salud dice quién es el servidor, sin sesión, y el identificador no cambia', async () => {
    const a = (await t.http().get('/api/salud').expect(200)).body;
    expect(a).toMatchObject({ estado: 'ok', sistema: 'farmacia', farmacia: 'Farmacia de Prueba' });
    expect(a.instalacion).toMatch(/^[0-9a-f-]{36}$/);
    expect(typeof a.equipo).toBe('string');

    const b = (await t.http().get('/api/salud').expect(200)).body;
    expect(b.instalacion).toBe(a.instalacion);
    const guardado = await t.prisma.configuracion.findFirst({ select: { instalacionId: true } });
    expect(guardado?.instalacionId).toBe(a.instalacion);
  });

  it('el administrador obtiene el enlace para compartir', async () => {
    const r = (await t.http().get('/api/acceso/enlace').set({ Authorization: `Bearer ${admin}` }).expect(200)).body;
    expect(r.url).toMatch(/^http:\/\/.+:\d+\/$/);
    expect(r).toMatchObject({ farmacia: 'Farmacia de Prueba', publico: false });
    expect(typeof r.nombrePc).toBe('string');
    expect(r).not.toHaveProperty('alternativas');
    expect(r.instalacion).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sin permiso de configuración o sin sesión no se puede pedir el enlace', async () => {
    await t.http().get('/api/acceso/enlace').set({ Authorization: `Bearer ${cajero}` }).expect(403);
    await t.http().get('/api/acceso/enlace').expect(401);
  });
});
