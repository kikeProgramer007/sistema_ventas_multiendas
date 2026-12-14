import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

// Quién puede hacer qué. El guard revisa el usuario en la base en CADA petición.
describe('Sesión y permisos', () => {
  let t: AppDePrueba;
  let admin: string;
  let loteId: number;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    loteId = (await t.crearProducto({ existencia: 100 })).loteId;
  });
  afterAll(() => t.cerrar());

  const get = (ruta: string, token?: string) => {
    const req = t.http().get(ruta);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const post = (ruta: string, body: object, token: string) => t.http().post(ruta).set('Authorization', `Bearer ${token}`).send(body);

  it('/api/salud es pública', async () => {
    const res = await get('/api/salud').expect(200);
    expect(res.body.estado).toBe('ok');
  });

  it('sin sesión o con un token falso: 401', async () => {
    await get('/api/productos').expect(401);
    await get('/api/productos', 'token-inventado').expect(401);
  });

  it('el administrador entra a todo', async () => {
    for (const ruta of ['/api/productos', '/api/clientes', '/api/usuarios', '/api/ventas', '/api/reportes/inventario']) {
      await get(ruta, admin).expect(200);
    }
  });

  describe('cajero (solo "nueva_venta")', () => {
    let cajero: string;
    let ventaId: number;

    beforeAll(async () => {
      cajero = (await t.crearUsuario('cajero', ['nueva_venta'])).token;
      ventaId = (await post('/api/ventas', { items: [{ tipo: 'producto', productoId: loteId, cantidad: 1 }] }, cajero).expect(201)).body.id;
    });

    it('puede vender, buscar productos y reimprimir el ticket', async () => {
      await get('/api/ventas/productos?q=Producto', cajero).expect(200);
      await get(`/api/ventas/${ventaId}`, cajero).expect(200);
      await get(`/api/ventas/${ventaId}/ticket`, cajero).expect(200);
    });

    it('no ve el historial, los reportes, productos ni usuarios', async () => {
      for (const ruta of ['/api/ventas', '/api/reportes/inventario', '/api/productos', '/api/usuarios']) {
        await get(ruta, cajero).expect(403);
      }
    });

    it('no puede anular', async () => {
      await post(`/api/ventas/${ventaId}/anular`, { tipo: 'Otro', descripcion: 'Intento del cajero' }, cajero).expect(403);
    });

    it('no puede darse permisos a sí mismo', async () => {
      await t.http().patch('/api/usuarios/1').set('Authorization', `Bearer ${cajero}`).send({}).expect(403);
    });
  });

  it('con el permiso "anular_ventas" sí puede anular', async () => {
    const supervisor = (await t.crearUsuario('supervisor', ['anular_ventas'])).token;
    const venta = (await post('/api/ventas', { items: [{ tipo: 'producto', productoId: loteId, cantidad: 1 }] }, admin).expect(201)).body;
    await post(`/api/ventas/${venta.id}/anular`, { tipo: 'Otro', descripcion: 'Error al cobrar' }, supervisor).expect(200);
  });

  it('quitar un permiso surte efecto al instante, sin cerrar sesión', async () => {
    const { id, token } = await t.crearUsuario('vendedor', ['productos']);
    await get('/api/productos', token).expect(200);
    await t.prisma.usuarioPermiso.deleteMany({ where: { usuarioId: id } });
    await get('/api/productos', token).expect(403);
  });

  it('un usuario desactivado pierde el acceso aunque tenga un token válido', async () => {
    const { id, token } = await t.crearUsuario('temporal', ['productos']);
    await t.http().delete(`/api/usuarios/${id}`).set('Authorization', `Bearer ${admin}`).expect((r: { status: number }) => expect(r.status).toBeLessThan(300));
    await get('/api/productos', token).expect(401);
    await t.http().post('/api/auth/login').send({ usuario: 'temporal', clave: 'clave123' }).expect(401);
  });

  it('respaldos: crear, listar y descargar (solo con permiso "configuracion")', async () => {
    const creado = (await t.http().post('/api/respaldos').set('Authorization', `Bearer ${admin}`).expect(201)).body;
    expect(creado.nombre).toMatch(/^farmacia_\d{4}-\d{2}-\d{2}_\d{6}\.db$/);
    expect(creado.tamano).toBeGreaterThan(0);
    const lista = (await get('/api/respaldos', admin).expect(200)).body;
    expect(lista[0].nombre).toBe(creado.nombre);
    await get(`/api/respaldos/${creado.nombre}`, admin).expect(200);
    await get('/api/respaldos/..%2F..%2Fetc%2Fpasswd', admin).expect(404);
    const sinPermiso = (await t.crearUsuario('sinconfig', ['ventas'])).token;
    await get('/api/respaldos', sinPermiso).expect(403);
  });

  it('cambiar la contraseña cierra las sesiones abiertas de ese usuario', async () => {
    const { id, token } = await t.crearUsuario('cambia', ['nueva_venta']);
    await get('/api/auth/me', token).expect(200);
    await t.http().patch(`/api/usuarios/${id}/clave`).set('Authorization', `Bearer ${admin}`).send({ clave: 'nueva123' }).expect(200);
    await get('/api/auth/me', token).expect(401);
    // Quien cambia su propia contraseña recibe un token nuevo y sigue dentro
    const propio = await t.login('cambia', 'nueva123');
    const res = await t.http().patch('/api/auth/clave').set('Authorization', `Bearer ${propio}`).send({ actual: 'nueva123', nueva: 'otra1234' }).expect(200);
    await get('/api/auth/me', propio).expect(401);
    await get('/api/auth/me', res.body.token).expect(200);
  });

  it('no deja eliminar un producto que todavía tiene stock', async () => {
    const p = await t.crearProducto({ existencia: 5 });
    const res = await t.http().delete(`/api/productos/${p.id}`).set('Authorization', `Bearer ${admin}`).expect(409);
    expect(res.body.message).toContain('5 unidades');
    const vacio = await t.crearProducto({ existencia: 0 });
    await t.http().delete(`/api/productos/${vacio.id}`).set('Authorization', `Bearer ${admin}`).expect(200);
  });

  it('bloquea el login después de 5 contraseñas incorrectas', async () => {
    await t.crearUsuario('olvidadizo', []);
    for (let i = 0; i < 5; i++) {
      await t.http().post('/api/auth/login').send({ usuario: 'olvidadizo', clave: 'mala' }).expect(401);
    }
    const res = await t.http().post('/api/auth/login').send({ usuario: 'olvidadizo', clave: 'clave123' }).expect(429);
    expect(res.body.message).toContain('Demasiados intentos');
    // Otro usuario desde la misma PC sigue pudiendo entrar
    await t.login('admin', CLAVE_ADMIN);
  });
});
