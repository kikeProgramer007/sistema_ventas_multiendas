import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

// WAV mínimo válido (cabecera RIFF/WAVE + unas muestras).
function wav(bytes = 64): Buffer {
  const b = Buffer.alloc(44 + bytes);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + bytes, 4);
  b.write('WAVE', 8);
  b.write('fmt ', 12);
  b.write('data', 36);
  b.writeUInt32LE(bytes, 40);
  return b;
}

describe('Sonidos del sistema', () => {
  let t: AppDePrueba;
  let admin: string;
  let vendedor: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    vendedor = (await t.crearUsuario('cajero-sonidos', ['nueva_venta'])).token;
  });
  afterAll(() => t.cerrar());

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const subir = (archivo: Buffer | string, nombre = 'Mi sonido', token = admin) =>
    t
      .http()
      .post(`/api/sonidos?nombre=${encodeURIComponent(nombre)}`)
      .set(auth(token))
      .set('Content-Type', 'application/octet-stream')
      .send(archivo);
  const configuracion = async () => (await t.http().get('/api/sonidos/configuracion').set(auth()).expect(200)).body;
  const guardar = (body: object, token = admin) => t.http().put('/api/sonidos/configuracion').set(auth(token)).send(body);

  it('trae 4 sonidos predeterminados, uno asignado a cada evento', async () => {
    const config = await configuracion();
    expect(config).toMatchObject({ activos: true, volumen: 70 });
    const lista = (await t.http().get('/api/sonidos').set(auth()).expect(200)).body;
    expect(lista).toHaveLength(5);
    expect(lista.every((s: { predeterminado: boolean }) => s.predeterminado)).toBe(true);
    for (const evento of ['venta', 'exito', 'error', 'notificacion', 'advertencia']) {
      const asignado = lista.find((s: { id: number }) => s.id === config.eventos[evento]);
      expect(asignado.eventos).toContain(evento);
    }
    const audio = await t.http().get(`/api/sonidos/${config.eventos.venta}/audio`).set(auth()).buffer(true).expect(200);
    expect(audio.headers['content-type']).toBe('audio/wav');
    expect(Buffer.from(audio.body as Buffer).toString('ascii', 0, 4)).toBe('RIFF');
  });

  it('sube MP3/WAV y rechaza otros formatos o archivos grandes', async () => {
    const res = await subir(wav(), 'Caja registradora').expect(201);
    expect(res.body).toMatchObject({ nombre: 'Caja registradora', tipo: 'audio/wav', eventos: [] });
    await subir(Buffer.concat([Buffer.from('ID3'), Buffer.alloc(40)]), 'Con etiquetas').expect(201);
    expect((await subir(Buffer.from('esto no es audio'), 'Texto').expect(400)).body.message).toContain('MP3 ni WAV');
    expect((await subir(Buffer.alloc(2 * 1024 * 1024 + 10), 'Enorme').expect(413)).body.message).toContain('2 MB');
    expect((await subir(wav(), '   ').expect(400)).body.errores[0].campo).toBe('nombre');
  });

  it('no deja eliminar un sonido asignado y explica a qué evento está asignado', async () => {
    const nuevo = (await subir(wav(), 'Para ventas').expect(201)).body;
    const config = await configuracion();
    const anteriorVenta = config.eventos.venta;
    await guardar({ ...config, volumen: 40, eventos: { ...config.eventos, venta: nuevo.id } }).expect(200);

    const res = await t.http().delete(`/api/sonidos/${nuevo.id}`).set(auth()).expect(409);
    expect(res.body.codigo).toBe('SONIDO_EN_USO');
    expect(res.body.message).toContain('Registro de productos o servicios en ventas');

    // El predeterminado que quedó libre sí se puede eliminar.
    await t.http().delete(`/api/sonidos/${anteriorVenta}`).set(auth()).expect(200);
    expect((await configuracion()).volumen).toBe(40);
  });

  it('no acepta asignar un sonido que no existe', async () => {
    const config = await configuracion();
    await guardar({ ...config, eventos: { ...config.eventos, error: 999999 } }).expect(400);
    await guardar({ ...config, volumen: 150 }).expect(400);
  });

  it('un vendedor escucha los sonidos pero no los administra', async () => {
    const config = (await t.http().get('/api/sonidos/configuracion').set(auth(vendedor)).expect(200)).body;
    await t.http().get(`/api/sonidos/${config.eventos.error}/audio`).set(auth(vendedor)).expect(200);
    await t.http().get('/api/sonidos').set(auth(vendedor)).expect(403);
    await subir(wav(), 'Intento', vendedor).expect(403);
    await guardar({ ...config, activos: false }, vendedor).expect(403);
    await t.http().delete(`/api/sonidos/${config.eventos.error}`).set(auth(vendedor)).expect(403);
  });
});
