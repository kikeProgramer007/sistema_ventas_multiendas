import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

// Claves de prueba: el sistema verifica con la pública; aquí se firma con la privada, igual que el
// servicio de licencias (versión instalada) o el panel de cuentas (suscripciones en la nube).
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
process.env.LICENCIA_CLAVE_PUBLICA = publicKey.export({ type: 'spki', format: 'pem' }).toString();

const DIA = 86_400_000;
function certificado(datos: Record<string, unknown>) {
  const contenido = { sistema: 'farmacia', serial: 'SUSC-0001', empresa: 'Repuestos El Camión', emitido: new Date().toISOString(), ...datos };
  const bytes = Buffer.from(JSON.stringify(contenido));
  return `${bytes.toString('base64url')}.${sign(null, bytes, privateKey).toString('base64url')}`;
}
const suscripcion = (datos: Record<string, unknown>) => certificado({ v: 2, modalidad: 'SUSCRIPCION', plan: 'PRO', ...datos });

describe('Licencia v2: pago único y suscripción con el mismo certificado', () => {
  let t: AppDePrueba;
  let admin: string;
  let equipo: string;

  const auth = () => ({ Authorization: `Bearer ${admin}` });
  const licencia = async () => (await t.http().get('/api/licencia').set(auth()).expect(200)).body;
  const activar = (codigo: string) => t.http().post('/api/licencia/activar-manual').set(auth()).send({ codigo });
  const recargar = async () => {
    const { LicenciaService } = await import('../src/sistema/licencias/licencia.service.js');
    t.app.get(LicenciaService).invalidar();
  };

  beforeAll(async () => {
    t = await crearAppDePrueba({ rubro: 'REPUESTOS' });
    admin = await t.login('admin', CLAVE_ADMIN, false);
    equipo = (await licencia()).equipo;
  });
  afterAll(() => t.cerrar());

  it('un certificado v1 (lo vendido hasta hoy) sigue siendo de pago único y no vence', async () => {
    const l = (await activar(certificado({ v: 1, equipo })).expect(200)).body;
    expect(l).toMatchObject({ estado: 'activada', modalidad: 'PERPETUA', vence: null, diasParaVencer: null });
  });

  it('una suscripción vigente activa el sistema y muestra plan y vencimiento', async () => {
    const vence = new Date(Date.now() + 20 * DIA).toISOString();
    const l = (await activar(suscripcion({ equipo, vence })).expect(200)).body;
    expect(l).toMatchObject({ estado: 'activada', modalidad: 'SUSCRIPCION', plan: 'PRO', vence });
    expect(l.diasParaVencer).toBe(20);
    await t.http().get('/api/productos').set(auth()).expect(200);
  });

  it('una suscripción vencida bloquea el sistema sin perder datos, y la renovación lo desbloquea', async () => {
    const archivo = process.env.LICENCIA_ARCHIVO!;
    const guardado = JSON.parse(readFileSync(archivo, 'utf8'));
    // Se guarda directamente (simula que pasó el tiempo): activar uno vencido se rechaza.
    writeFileSync(archivo, JSON.stringify({ ...guardado, certificado: suscripcion({ equipo, vence: new Date(Date.now() - DIA).toISOString() }) }));
    await recargar();
    expect(await licencia()).toMatchObject({ estado: 'vencida', modalidad: 'SUSCRIPCION' });
    const r = await t.http().get('/api/productos').set(auth()).expect(402);
    expect(r.body).toMatchObject({ codigo: 'LICENCIA_VENCIDA' });
    expect(r.body.message).toContain('La suscripción venció');
    await t.http().get('/api/respaldos').set(auth()).expect(200);

    await activar(suscripcion({ equipo, vence: new Date(Date.now() + 30 * DIA).toISOString() })).expect(200);
    await t.http().get('/api/productos').set(auth()).expect(200);
  });

  it('no acepta un código ya vencido ni una suscripción sin fecha de vencimiento', async () => {
    const vencido = await activar(suscripcion({ equipo, vence: new Date(Date.now() - DIA).toISOString() })).expect(400);
    expect(vencido.body.codigo).toBe('LICENCIA_VENCIDA');
    await activar(suscripcion({ equipo })).expect(400);
  });

  it('atrasar el reloj no devuelve días: cuenta la fecha más reciente que vio el sistema', async () => {
    await activar(suscripcion({ equipo, vence: new Date(Date.now() + 5 * DIA).toISOString() })).expect(200);
    const archivo = process.env.LICENCIA_ARCHIVO!;
    const guardado = JSON.parse(readFileSync(archivo, 'utf8'));
    writeFileSync(archivo, JSON.stringify({ ...guardado, ultimaFecha: new Date(Date.now() + 10 * DIA).toISOString() }));
    await recargar();
    expect(await licencia()).toMatchObject({ estado: 'vencida' });
    writeFileSync(archivo, JSON.stringify({ ...guardado, ultimaFecha: new Date().toISOString() }));
    await recargar();
  });

  it('una suscripción atada a la instalación vale en cualquier equipo de esa instalación, no en otra', async () => {
    await t.prisma.configuracion.updateMany({ data: { instalacionId: 'instalacion-cliente-1' } });
    const vence = new Date(Date.now() + 30 * DIA).toISOString();
    const l = (await activar(suscripcion({ equipo: 'SERVIDOR-NUBE', instalacion: 'instalacion-cliente-1', vence })).expect(200)).body;
    expect(l).toMatchObject({ estado: 'activada', modalidad: 'SUSCRIPCION' });
    const otra = await activar(suscripcion({ equipo: 'SERVIDOR-NUBE', instalacion: 'otra-instalacion', vence })).expect(400);
    expect(otra.body.codigo).toBe('LICENCIA_OTRO_EQUIPO');
  });
});

describe('MODO=nube: sin funciones de red local ni registro desde el navegador', () => {
  let t: AppDePrueba;
  let admin: string;
  const anterior = process.env.MODO;

  beforeAll(async () => {
    process.env.MODO = 'nube';
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN, false);
  });
  afterAll(async () => {
    await t.cerrar();
    if (anterior === undefined) delete process.env.MODO;
    else process.env.MODO = anterior;
  });

  const auth = () => ({ Authorization: `Bearer ${admin}` });

  it('informa la modalidad y oculta las rutas de la versión instalada', async () => {
    expect((await t.http().get('/api/tienda').expect(200)).body.modalidad).toBe('nube');
    await t.http().get('/api/acceso/enlace').set(auth()).expect(404);
    await t.http().get('/api/sistema/version').set(auth()).expect(404);
    await t.http().post('/api/licencia/activar-manual').set(auth()).send({ codigo: 'x'.repeat(50) }).expect(404);
    await t.http().post('/api/tienda').send({}).expect(404);
  });

  it('las operaciones del negocio funcionan igual', async () => {
    await t.http().get('/api/licencia').set(auth()).expect(200);
    await t.http().get('/api/productos').set(auth()).expect(200);
  });
});
