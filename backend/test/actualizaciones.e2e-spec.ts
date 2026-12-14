import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

describe('Aviso de versión nueva', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;
  let servidor: Server;
  let ultima: Record<string, unknown> = { version: null, hayNueva: false };
  let consulta = '';

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    // Servicio de Bitsys de mentira (GET /api/v1/versiones/ultima)
    servidor = createServer((req, res) => {
      consulta = req.url ?? '';
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(ultima));
    });
    await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));
    process.env.LICENCIAS_URL = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
    process.env.FARMACIA_VERSION = '2.3.0';

    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajero = (await t.crearUsuario('cajero-version', ['nueva_venta'])).token;
  });
  afterAll(async () => {
    await t.cerrar();
    servidor.close();
  });

  it('muestra la versión instalada; sin consultar todavía no hay versión nueva', async () => {
    const r = (await t.http().get('/api/sistema/version').set(auth(cajero)).expect(200)).body;
    expect(r).toMatchObject({ actual: '2.3.0', nueva: null, revisadoEn: null });
  });

  it('"Buscar actualizaciones" consulta al servicio y avisa si hay una más nueva', async () => {
    ultima = { version: '2.4.0', notas: 'Mejoras en reportes', obligatoria: false, publicadaEn: '2026-12-20T10:00:00.000Z', tamano: 123, sha256: 'x', descarga: 'https://apilicencias.bitsys.com.bo/api/v1/descargas/farmacia/2.4.0', hayNueva: true };
    const r = (await t.http().post('/api/sistema/version/revisar').set(auth()).expect(200)).body;
    expect(consulta).toContain('sistema=farmacia');
    expect(consulta).toContain('actual=2.3.0');
    expect(r.nueva).toMatchObject({ version: '2.4.0', notas: 'Mejoras en reportes', descarga: expect.stringContaining('/descargas/farmacia/2.4.0') });
    // Cualquier usuario lo ve (sin volver a consultar)
    expect((await t.http().get('/api/sistema/version').set(auth(cajero)).expect(200)).body.nueva.version).toBe('2.4.0');
  });

  it('si la publicada es la misma o más vieja, no hay aviso; solo el administrador puede buscar', async () => {
    ultima = { version: '2.3.0', notas: '', obligatoria: false, publicadaEn: null, tamano: 1, sha256: 'x', descarga: 'x', hayNueva: false };
    expect((await t.http().post('/api/sistema/version/revisar').set(auth()).expect(200)).body.nueva).toBeNull();
    await t.http().post('/api/sistema/version/revisar').set(auth(cajero)).expect(403);
  });

  it('sin conexión con el servicio responde un error claro', async () => {
    const url = process.env.LICENCIAS_URL;
    process.env.LICENCIAS_URL = 'http://127.0.0.1:1';
    const r = await t.http().post('/api/sistema/version/revisar').set(auth()).expect(503);
    expect(r.body.message).toContain('No se pudo consultar');
    process.env.LICENCIAS_URL = url;
  });
});
