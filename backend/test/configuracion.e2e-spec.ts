import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

/** PNG real de 4x2 px (el ticket lo dibuja con PDFKit). */
function png(): Buffer {
  const trozo = (tipo: string, d: Buffer) => {
    const largo = Buffer.alloc(4);
    largo.writeUInt32BE(d.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(tipo), d])));
    return Buffer.concat([largo, Buffer.from(tipo), d, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(4, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const filas = Buffer.concat([0, 1].map(() => Buffer.concat([Buffer.from([0]), Buffer.alloc(12, 0x40)])));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), trozo('IHDR', ihdr), trozo('IDAT', deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]);
}
function crc32(b: Buffer) {
  let c = ~0;
  for (const byte of b) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

describe('Datos de la empresa: logo y pie del ticket', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajero = (await t.crearUsuario('cajero-logo', ['nueva_venta'])).token;
  });
  afterAll(() => t.cerrar());

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const subirLogo = (archivo: Buffer | string, token = admin) =>
    t.http().put('/api/configuracion/logo').set(auth(token)).set('Content-Type', 'application/octet-stream').send(archivo);

  it('guarda el pie del ticket (vacío = sin pie) y valida máximo 3 líneas', async () => {
    const base = (await t.http().get('/api/configuracion').set(auth()).expect(200)).body;
    expect(base).toMatchObject({ pieTicket: '¡Gracias por su compra!', logo: null });
    const r = await t.http().put('/api/configuracion').set(auth()).send({ ...base, pieTicket: 'Gracias por su preferencia' }).expect(200);
    expect(r.body.pieTicket).toBe('Gracias por su preferencia');
    const mal = await t.http().put('/api/configuracion').set(auth()).send({ ...base, pieTicket: 'a\nb\nc\nd' }).expect(400);
    expect(JSON.stringify(mal.body)).toContain('Máximo 3 líneas');
  });

  it('sube el logo y se ve sin sesión en la pantalla de ingreso; el ticket de venta no lo lleva', async () => {
    const r = (await subirLogo(png()).expect(200)).body;
    expect(r.logo).toBe('/api/configuracion/logo?v=1');
    expect((await subirLogo(png()).expect(200)).body.logo).toBe('/api/configuracion/logo?v=2');

    const marca = (await t.http().get('/api/configuracion/marca').expect(200)).body; // sin token
    expect(marca).toEqual({ nombre: expect.any(String), logo: '/api/configuracion/logo?v=2' });
    const img = await t.http().get(marca.logo).buffer(true).expect(200);
    expect(img.headers['content-type']).toBe('image/png');

    const p = await t.crearProducto({ existencia: 3, precio: 500 });
    const venta = (await t.http().post('/api/ventas').set(auth(cajero)).send({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }] }).expect(201)).body;
    const pdf = await t.http().get(`/api/ventas/${venta.id}/ticket`).set(auth(cajero)).buffer(true).expect(200);
    expect(pdf.body.toString('latin1')).not.toContain('/Subtype /Image');
  });

  it('solo con permiso "configuracion"; rechaza archivos que no son imagen; quitar el logo', async () => {
    await subirLogo(png(), cajero).expect(403);
    await t.http().put('/api/configuracion').set(auth(cajero)).send({ nombre: 'X' }).expect(403);
    expect((await subirLogo('hola').expect(400)).body.message).toContain('PNG o JPG');
    expect((await t.http().delete('/api/configuracion/logo').set(auth()).expect(200)).body.logo).toBeNull();
    await t.http().get('/api/configuracion/logo').expect(404);
    expect((await t.http().get('/api/configuracion/marca').expect(200)).body.logo).toBeNull();
  });
});
