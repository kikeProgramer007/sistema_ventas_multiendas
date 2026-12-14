import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

// Todos los errores salen con el mismo formato, para que el frontend los muestre con su detalle.
describe('Formato de errores', () => {
  let t: AppDePrueba;
  let admin: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const base = (cuerpo: Record<string, unknown>, metodo: string, ruta: string) => {
    expect(cuerpo.referencia).toMatch(/^[0-9A-F]{8}$/);
    expect(cuerpo.metodo).toBe(metodo);
    expect(cuerpo.ruta).toBe(ruta);
    expect(Number.isNaN(Date.parse(String(cuerpo.fecha)))).toBe(false);
  };

  it('validación: título, mensaje y errores por campo', async () => {
    const res = await t.http().post('/api/ventas/1/anular').set('Authorization', `Bearer ${admin}`).send({}).expect(400);
    expect(res.body).toMatchObject({ statusCode: 400, error: 'Datos no válidos', message: 'Datos no válidos' });
    expect(res.body.errores.map((e: { campo: string }) => e.campo)).toEqual(expect.arrayContaining(['tipo', 'descripcion']));
    base(res.body, 'POST', '/api/ventas/1/anular');
  });

  it('negocio (404) en español con referencia', async () => {
    const res = await t
      .http()
      .post('/api/ventas/999999/anular')
      .set('Authorization', `Bearer ${admin}`)
      .send({ tipo: 'Otro', descripcion: 'No existe' })
      .expect(404);
    expect(res.body).toMatchObject({ statusCode: 404, error: 'No encontrado', message: 'Venta no encontrada' });
    base(res.body, 'POST', '/api/ventas/999999/anular');
  });

  it('ruta inexistente: mensaje traducido y el original en el detalle; la query no se devuelve', async () => {
    const res = await t.http().get('/api/no-existe?token=secreto').set('Authorization', `Bearer ${admin}`).expect(404);
    expect(res.body.message).toBe('La ruta solicitada no existe en el servidor.');
    expect(res.body.detalle).toContain('Cannot GET');
    base(res.body, 'GET', '/api/no-existe');
    expect(JSON.stringify(res.body)).not.toContain('secreto');
  });

  it('JSON mal formado: mensaje claro', async () => {
    const res = await t
      .http()
      .post('/api/ventas')
      .set('Authorization', `Bearer ${admin}`)
      .set('Content-Type', 'application/json')
      .send('{"items": [')
      .expect(400);
    expect(res.body.message).toBe('Los datos enviados no tienen un formato válido.');
    expect(res.body.detalle).toBeTruthy();
  });

  it('sin sesión: 401 con el mismo formato', async () => {
    const res = await t.http().get('/api/productos').expect(401);
    expect(res.body.error).toBe('Sesión no válida');
    base(res.body, 'GET', '/api/productos');
  });
});
