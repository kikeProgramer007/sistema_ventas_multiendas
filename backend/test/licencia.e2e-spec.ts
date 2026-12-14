import { createServer, type Server } from 'node:http';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

// Claves de prueba: el sistema verifica con la pública (LICENCIA_CLAVE_PUBLICA); aquí se firma con la privada,
// igual que lo hace el servicio de licencias.
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
process.env.LICENCIA_CLAVE_PUBLICA = publicKey.export({ type: 'spki', format: 'pem' }).toString();

function certificado(datos: { sistema?: string; serial?: string; empresa?: string; equipo: string }) {
  const contenido = { v: 1, sistema: 'farmacia', serial: 'FARM-AAAAA-BBBBB-CCCCC', empresa: 'Farmacia San José', ...datos, emitido: new Date().toISOString() };
  const bytes = Buffer.from(JSON.stringify(contenido));
  return `${bytes.toString('base64url')}.${sign(null, bytes, privateKey).toString('base64url')}`;
}

describe('Licencia: prueba de 30 días, bloqueo y activación', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;
  let equipo: string;
  let servidor: Server;
  let pedidoRecibido: Record<string, unknown> | null = null;

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const licencia = async () => (await t.http().get('/api/licencia').set(auth()).expect(200)).body;
  const recargar = async () => {
    const { LicenciaService } = await import('../src/sistema/licencias/licencia.service.js');
    t.app.get(LicenciaService).invalidar();
  };

  beforeAll(async () => {
    // Servicio de licencias de mentira: responde como apilicencias.bitsys.com.bo
    servidor = createServer((req, res) => {
      let cuerpo = '';
      req.on('data', (c) => (cuerpo += c));
      req.on('end', () => {
        pedidoRecibido = JSON.parse(cuerpo);
        const p = pedidoRecibido as { serial: string; equipo: string };
        res.setHeader('Content-Type', 'application/json');
        if (p.serial !== 'FARM-AAAAA-BBBBB-CCCCC') {
          res.statusCode = 404;
          res.end(JSON.stringify({ message: 'El serial no es válido. Revísalo o comunícate con el proveedor del sistema.' }));
          return;
        }
        res.end(JSON.stringify({ certificado: certificado({ equipo: p.equipo }), serial: p.serial, empresa: 'Farmacia San José' }));
      });
    });
    await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));
    process.env.LICENCIAS_URL = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;

    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajero = (await t.crearUsuario('cajero-licencia', ['nueva_venta', 'productos'])).token;
  });
  afterAll(async () => {
    await t.cerrar();
    servidor.close();
  });

  it('una instalación nueva empieza con 30 días de prueba y su código de equipo', async () => {
    const l = await licencia();
    expect(l).toMatchObject({ estado: 'prueba', diasRestantes: 30, empresa: null });
    expect(l.equipo).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    equipo = l.equipo;
    await t.http().get('/api/productos').set(auth(cajero)).expect(200);
  });

  it('al terminar la prueba se bloquea el sistema, pero no la sesión, la licencia ni los respaldos', async () => {
    const archivo = process.env.LICENCIA_ARCHIVO!;
    const guardado = JSON.parse(readFileSync(archivo, 'utf8'));
    writeFileSync(archivo, JSON.stringify({ ...guardado, pruebaDesde: new Date(Date.now() - 31 * 86_400_000).toISOString() }));
    await t.prisma.usuario.updateMany({ data: { creadoEn: new Date(Date.now() - 31 * 86_400_000) } });
    await recargar();

    expect(await licencia()).toMatchObject({ estado: 'vencida', diasRestantes: 0 });
    const r = await t.http().get('/api/productos').set(auth(cajero)).expect(402);
    expect(r.body.codigo).toBe('LICENCIA_VENCIDA');
    await t.http().get('/api/auth/me').set(auth(cajero)).expect(200);
    await t.http().get('/api/respaldos').set(auth()).expect(200);
    await t.http().get('/api/configuracion').set(auth()).expect(200);
    await t.http().get('/api/salud').expect(200);
  });

  it('el cajero no puede activar; un serial falso muestra el mensaje del servidor de licencias', async () => {
    await t.http().post('/api/licencia/activar').set(auth(cajero)).send({ serial: 'FARM-AAAAA-BBBBB-CCCCC' }).expect(403);
    const r = await t.http().post('/api/licencia/activar').set(auth()).send({ serial: 'FARM-ZZZZZ-ZZZZZ-ZZZZZ' }).expect(400);
    expect(r.body.message).toContain('El serial no es válido');
  });

  it('un código de activación de otra PC o de otro sistema se rechaza', async () => {
    const otraPc = await t.http().post('/api/licencia/activar-manual').set(auth()).send({ codigo: certificado({ equipo: '0000-1111-2222-3333' }) }).expect(400);
    expect(otraPc.body.codigo).toBe('LICENCIA_OTRO_EQUIPO');
    const otroSistema = await t.http().post('/api/licencia/activar-manual').set(auth()).send({ codigo: certificado({ equipo, sistema: 'restaurante' }) }).expect(400);
    expect(otroSistema.body.message).toContain('otro sistema');
    const alterado = certificado({ equipo }).replace(/^./, 'x');
    await t.http().post('/api/licencia/activar-manual').set(auth()).send({ codigo: alterado }).expect(400);
  });

  it('se activa en línea con el serial: vuelve a funcionar todo y el nombre se sigue cambiando en Configuración', async () => {
    const l = (await t.http().post('/api/licencia/activar').set(auth()).send({ serial: 'FARM-AAAAA-BBBBB-CCCCC' }).expect(200)).body;
    expect(l).toMatchObject({ estado: 'activada', empresa: 'Farmacia San José', serial: 'FARM-AAAAA-BBBBB-CCCCC' });
    expect(pedidoRecibido).toMatchObject({ sistema: 'farmacia', serial: 'FARM-AAAAA-BBBBB-CCCCC', equipo });

    await t.http().get('/api/productos').set(auth(cajero)).expect(200);
    const config = (await t.http().get('/api/configuracion').set(auth()).expect(200)).body;
    const guardada = (await t.http().put('/api/configuracion').set(auth()).send({ ...config, nombre: 'Botica Central' }).expect(200)).body;
    expect(guardada.nombre).toBe('Botica Central');
  });

  it('la activación queda guardada: sigue activada al recalcular (sin volver a consultar)', async () => {
    pedidoRecibido = null;
    await recargar();
    expect(await licencia()).toMatchObject({ estado: 'activada', empresa: 'Farmacia San José' });
    expect(pedidoRecibido).toBeNull();
  });
});
