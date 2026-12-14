import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Notificaciones', () => {
  let t: AppDePrueba;
  let admin: string;
  let supervisor: string; // ve ventas y productos
  let cajero: string; // solo vende

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    supervisor = (await t.crearUsuario('supervisor-n', ['ventas', 'productos', 'nueva_venta'])).token;
    cajero = (await t.crearUsuario('cajero-n', ['nueva_venta'])).token;
  });
  afterAll(() => t.cerrar());

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const listar = async (token: string, estado = 'todas') =>
    (await t.http().get(`/api/notificaciones?estado=${estado}`).set(auth(token)).expect(200)).body as {
      datos: { id: number; titulo: string; leida: boolean; categoria: string }[];
      noLeidas: number;
    };
  const titulos = async (token: string) => (await listar(token)).datos.map((n) => n.titulo);
  const crear = (token: string, body: object) => t.http().post('/api/notificaciones').set(auth(token)).send(body);

  it('un recordatorio es solo para quien lo crea; se marca como leído', async () => {
    const r = (await crear(cajero, { titulo: 'Llamar a la droguería', mensaje: 'Pedir amoxicilina' }).expect(201)).body;
    expect(r).toMatchObject({ categoria: 'recordatorio', leida: false, puedeEliminar: true });
    expect(await titulos(cajero)).toContain('Llamar a la droguería');
    expect(await titulos(supervisor)).not.toContain('Llamar a la droguería');

    const antes = (await listar(cajero)).noLeidas;
    await t.http().post(`/api/notificaciones/${r.id}/leida`).set(auth(cajero)).expect(200);
    expect((await listar(cajero)).noLeidas).toBe(antes - 1);
    // Otro usuario no puede marcar (ni ver) un recordatorio ajeno
    await t.http().post(`/api/notificaciones/${r.id}/leida`).set(auth(supervisor)).expect(404);
  });

  it('un aviso para todos solo lo envía el administrador y lo ven todos', async () => {
    await crear(cajero, { titulo: 'Intento', paraTodos: true }).expect(403);
    const aviso = (await crear(admin, { titulo: 'Inventario el sábado', paraTodos: true }).expect(201)).body;
    expect(aviso.categoria).toBe('aviso');
    expect(await titulos(cajero)).toContain('Inventario el sábado');
    expect(await titulos(supervisor)).toContain('Inventario el sábado');
    await t.http().delete(`/api/notificaciones/${aviso.id}`).set(auth(cajero)).expect(403);
    await t.http().delete(`/api/notificaciones/${aviso.id}`).set(auth(admin)).expect(200);
    expect(await titulos(cajero)).not.toContain('Inventario el sábado');
  });

  it('un recordatorio programado aparece recién a su hora; no se aceptan fechas pasadas', async () => {
    const pronto = new Date(Date.now() + 1500).toISOString();
    await crear(cajero, { titulo: 'Tomar la temperatura de la heladera', fechaAviso: pronto }).expect(201);
    expect(await titulos(cajero)).not.toContain('Tomar la temperatura de la heladera');
    const programadas = (await t.http().get('/api/notificaciones/programadas').set(auth(cajero)).expect(200)).body;
    expect(programadas.map((n: { titulo: string }) => n.titulo)).toContain('Tomar la temperatura de la heladera');
    await esperar(1700);
    expect(await titulos(cajero)).toContain('Tomar la temperatura de la heladera');

    const pasada = new Date(Date.now() - 3_600_000).toISOString();
    const res = await crear(cajero, { titulo: 'Tarde', fechaAviso: pasada }).expect(400);
    expect(res.body.errores[0].campo).toBe('fechaAviso');
  });

  it('avisos del sistema: venta anulada y producto agotado, según permisos y sin avisar a quien lo hizo', async () => {
    const p = await t.crearProducto({ existencia: 2, precio: 500 });
    const venta = (await t.http().post('/api/ventas').set(auth(admin)).send({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 2 }] }).expect(201)).body;
    await esperar(300);
    const agotado = (await titulos(supervisor)).find((x) => x.startsWith('Se agotó'));
    expect(agotado).toBeTruthy();
    expect(await titulos(cajero)).not.toContain(agotado); // sin permiso "productos"
    expect(await titulos(admin)).not.toContain(agotado); // lo provocó el admin

    await t.http().post(`/api/ventas/${venta.id}/anular`).set(auth(admin)).send({ tipo: 'Error al registrar la venta', descripcion: 'Prueba de aviso' }).expect(200);
    await esperar(300);
    const anulada = (await listar(supervisor)).datos.find((n) => n.categoria === 'venta');
    expect(anulada?.titulo).toContain(`N° ${String(venta.id).padStart(6, '0')} anulada`);
    expect((await listar(cajero)).datos.some((n) => n.categoria === 'venta')).toBe(false);
  });

  it('marcar todas como leídas', async () => {
    expect((await listar(supervisor)).noLeidas).toBeGreaterThan(0);
    await t.http().post('/api/notificaciones/leidas').set(auth(supervisor)).expect(200);
    expect((await listar(supervisor)).noLeidas).toBe(0);
    expect((await listar(supervisor, 'no_leidas')).datos).toHaveLength(0);
  });
});
