import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

const jpeg = (relleno = 64) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(relleno, 7)]);
const png = () => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(32, 1)]);

describe('Foto de los productos', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajero = (await t.crearUsuario('cajero-img', ['nueva_venta'])).token;
  });
  afterAll(() => t.cerrar());

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const subir = (id: number, archivo: Buffer | string, token = admin) =>
    t.http().put(`/api/productos/${id}/imagen`).set(auth(token)).set('Content-Type', 'application/octet-stream').send(archivo);

  it('sube la foto, aparece en el producto y en el buscador de la venta, y se ve sin sesión', async () => {
    const p = await t.crearProducto({ existencia: 5, precio: 500 });
    const r1 = (await subir(p.id, jpeg()).expect(200)).body;
    expect(r1.imagen).toBe(`/api/productos/${p.id}/imagen?v=1`);

    const producto = (await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body;
    expect(producto.imagen).toBe(r1.imagen);

    const ver = await t.http().get(r1.imagen).buffer(true).expect(200); // sin token
    expect(ver.headers['content-type']).toBe('image/jpeg');
    expect(ver.headers['cache-control']).toContain('immutable');

    // Cambiarla sube la versión (el navegador no muestra la anterior de su caché)
    const r2 = (await subir(p.id, png()).expect(200)).body;
    expect(r2.imagen).toBe(`/api/productos/${p.id}/imagen?v=2`);
    expect((await t.http().get(r2.imagen).expect(200)).headers['content-type']).toBe('image/png');

    const buscados = (await t.http().get(`/api/ventas/productos?q=${encodeURIComponent(producto.codigo)}`).set(auth(cajero)).expect(200)).body;
    expect(buscados[0].imagen).toBe(r2.imagen);
  });

  it('rechaza archivos que no son imágenes, productos inexistentes y a quien no tiene permiso', async () => {
    const p = await t.crearProducto({ existencia: 1 });
    expect((await subir(p.id, Buffer.from('no soy una imagen')).expect(400)).body.message).toContain('JPG, PNG o WEBP');
    await subir(999999, jpeg()).expect(404);
    await subir(p.id, jpeg(), cajero).expect(403);
    await subir(p.id, Buffer.alloc(3 * 1024 * 1024 + 10)).expect(413);
  });

  it('quitar la foto', async () => {
    const p = await t.crearProducto({ existencia: 1 });
    await subir(p.id, jpeg()).expect(200);
    expect((await t.http().delete(`/api/productos/${p.id}/imagen`).set(auth()).expect(200)).body.imagen).toBeNull();
    expect((await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body.imagen).toBeNull();
    await t.http().get(`/api/productos/${p.id}/imagen?v=1`).expect(404);
  });
});
