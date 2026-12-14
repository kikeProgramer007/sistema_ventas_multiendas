import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';
import { TurnosService } from '../src/comercial/caja/turnos.service.js';

describe('Caja olvidada abierta', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: { id: number; token: string };
  let loteId: number;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    cajero = await t.crearUsuario('cajero-olv', ['nueva_venta', 'gastos']); // caja abierta con fondo 0
    loteId = (await t.crearProducto({ existencia: 20, precio: 500 })).loteId;
  });
  afterAll(() => t.cerrar());

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const vender = () => t.http().post('/api/ventas').set(auth(cajero.token)).send({ items: [{ tipo: 'producto', productoId: loteId, cantidad: 1 }] });
  const configurar = async (cambios: object) => {
    const base = (await t.http().get('/api/configuracion').set(auth()).expect(200)).body;
    const { logo: _logo, ...datos } = base;
    return (await t.http().put('/api/configuracion').set(auth()).send({ ...datos, ...cambios }).expect(200)).body;
  };
  /** Lleva la caja del cajero a "ayer a las 08:00" (siempre más de 16 h atrás). */
  const abrirAyer = async () => {
    const ayer = new Date();
    ayer.setDate(ayer.getDate() - 1);
    ayer.setHours(8, 0, 0, 0);
    await t.prisma.cajaTurno.updateMany({ where: { usuarioId: cajero.id, cerradaEn: null }, data: { abiertaEn: ayer } });
  };

  it('por defecto solo avisa: la caja de ayer queda marcada pero se puede vender', async () => {
    expect((await configurar({})).cajaDiaAnterior).toBe('avisar');
    await abrirAyer();
    const turno = (await t.http().get('/api/caja/turno').set(auth(cajero.token)).expect(200)).body;
    expect(turno.deDiaAnterior).toBe(true);
    await vender().expect(201);
  });

  it('con "bloquear" no deja vender ni sacar efectivo hasta cerrar y abrir una nueva', async () => {
    expect((await configurar({ cajaDiaAnterior: 'bloquear' })).cajaDiaAnterior).toBe('bloquear');
    const r = await vender().expect(409);
    expect(r.body.codigo).toBe('CAJA_DIA_ANTERIOR');
    expect(r.body.message).toContain('Ciérrala');
    const categoriaId = (await t.http().get('/api/categorias-gasto').set(auth(cajero.token)).expect(200)).body[0].id;
    const g = await t.http().post('/api/gastos').set(auth(cajero.token)).send({ categoriaId, descripcion: 'Bolsas', monto: '1', metodo: 'efectivo' }).expect(409);
    expect(g.body.codigo).toBe('CAJA_DIA_ANTERIOR');
    // Por QR no toca la caja: sí se puede
    await t.http().post('/api/gastos').set(auth(cajero.token)).send({ categoriaId, descripcion: 'Internet', monto: '1', metodo: 'qr' }).expect(201);

    await t.http().post('/api/caja/turno/cerrar').set(auth(cajero.token)).send({ contado: '5' }).expect(200);
    const nueva = (await t.http().post('/api/caja/turno/abrir').set(auth(cajero.token)).send({ montoInicial: '0' }).expect(201)).body;
    expect(nueva.deDiaAnterior).toBe(false);
    await vender().expect(201);
    await configurar({ cajaDiaAnterior: 'avisar' });
  });

  it('avisa al administrador cuando una caja pasa las horas configuradas (una vez cada 24 h)', async () => {
    await configurar({ horasAvisoCaja: 6 });
    await abrirAyer();
    const turnos = t.app.get(TurnosService);
    const ahora = new Date();
    const antes = await t.prisma.notificacion.count({ where: { categoria: 'caja' } });
    // La caja del admin también está abierta, pero desde hace segundos: no cuenta.
    expect(await turnos.avisarCajasAbiertas(ahora)).toBe(1);
    expect(await turnos.avisarCajasAbiertas(ahora)).toBe(0); // ya avisado
    const n = await t.prisma.notificacion.findFirst({ where: { categoria: 'caja' }, orderBy: { id: 'desc' } });
    expect(n?.titulo).toMatch(/La caja de .+ lleva \d+ horas abierta/);
    expect(n?.permiso).toBe('arqueo');
    expect(await t.prisma.notificacion.count({ where: { categoria: 'caja' } })).toBe(antes + 1);
    // Un día después, si sigue abierta, vuelve a avisar
    expect(await turnos.avisarCajasAbiertas(new Date(ahora.getTime() + 25 * 3_600_000))).toBe(2);
  });

  it('valida la configuración', async () => {
    const base = (await t.http().get('/api/configuracion').set(auth()).expect(200)).body;
    const { logo: _logo, ...datos } = base;
    await t.http().put('/api/configuracion').set(auth()).send({ ...datos, horasAvisoCaja: 0 }).expect(400);
    await t.http().put('/api/configuracion').set(auth()).send({ ...datos, cajaDiaAnterior: 'cerrar' }).expect(400);
  });
});
