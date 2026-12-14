import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

describe('Reporte de cierres de caja', () => {
  let t: AppDePrueba;
  let admin: string;
  let uno: { id: number; token: string };
  let dos: { id: number; token: string };
  const ruta = '/api/reportes/cierres';
  const periodo = 'desde=2026-12-14&hasta=2026-12-14';
  const consultar = (token: string, filtros = '') =>
    t.http().get(ruta + '?' + periodo + filtros).set('Authorization', 'Bearer ' + token);

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    uno = await t.crearUsuario('caja-uno', ['ventas', 'arqueo']);
    dos = await t.crearUsuario('caja-dos', ['ventas', 'arqueo']);
    const registrar = (usuarioId: number, cierre: string | null, diferencia: number) => t.prisma.cajaTurno.create({
      data: {
        usuarioId, abiertaEn: new Date('2026-12-13T23:00:00'), cerradaEn: cierre ? new Date(cierre) : null,
        montoInicialCentavos: 1000, esperadoCentavos: 1000, contadoCentavos: 1000 + diferencia,
        diferenciaCentavos: diferencia, observacion: diferencia < 0 ? 'Falta cambio' : '',
      },
    });
    await registrar(uno.id, '2026-12-14T00:00:00', -150);
    await registrar(uno.id, '2026-12-14T23:59:59', 0);
    await registrar(dos.id, '2026-12-14T12:00:00', 300);
    await registrar(dos.id, '2026-12-15T00:00:00', 0);
    await registrar(dos.id, null, 0);
  });
  afterAll(() => t.cerrar());

  it('filtra por cierre, excluye abiertas y separa faltantes de sobrantes', async () => {
    const { body } = await consultar(admin).expect(200);
    expect(body).toMatchObject({ cuadrados: 1, faltantes: 150, sobrantes: 300 });
    expect(body.cierres).toHaveLength(3);
    expect(body.cajeros).toHaveLength(2);
    expect((await consultar(admin, '&usuarioIds=' + dos.id).expect(200)).body.cierres).toHaveLength(1);
    for (const resultado of ['cuadra', 'sobrante', 'faltante']) {
      expect((await consultar(admin, '&resultado=' + resultado).expect(200)).body.cierres).toHaveLength(1);
    }
    expect((await consultar(admin, '&q=cambio').expect(200)).body.cierres).toHaveLength(1);
    await consultar(admin, '&resultado=invalido').expect(400);
  });

  it('solo permite ver cierres propios al cajero y requiere arqueo', async () => {
    const { body } = await consultar(uno.token, '&usuarioIds=' + dos.id).expect(200);
    expect(body.cierres).toHaveLength(2);
    expect(body.cajeros).toEqual([]);
    expect(body.sobrantes).toBe(0);
    const tercero = await t.crearUsuario('sin-arqueo', ['ventas']);
    await consultar(tercero.token).expect(403);
  });

  it('separa ventas, ingresos y egresos sin acumular fondos iniciales en el flujo', async () => {
    const turno = await t.prisma.cajaTurno.findFirstOrThrow({ where: { usuarioId: dos.id, diferenciaCentavos: 300 } });
    const ref = { usuarioId: dos.id, turnoId: turno.id };
    await t.prisma.cajaTurno.update({ where: { id: turno.id }, data: { montoInicialQrCentavos: 500 } });
    const cliente = await t.prisma.cliente.create({ data: { nombre: 'Prueba' } });
    const venta = { ...ref, clienteId: cliente.id, totalCentavos: 1800, pagoEfectivoCentavos: 1000, pagoQrCentavos: 800 };
    await t.prisma.venta.createMany({ data: [venta, { ...venta, anulada: true }] });
    await t.prisma.otroIngreso.create({ data: { ...ref, categoriaId: (await t.prisma.categoriaIngreso.findFirstOrThrow()).id,
      descripcion: 'Aporte', montoCentavos: 400, metodo: 'efectivo' } });
    const gasto = { ...ref, categoriaId: (await t.prisma.categoriaGasto.findFirstOrThrow()).id,
      descripcion: 'Bolsas', montoCentavos: 200, metodo: 'efectivo' };
    await t.prisma.gasto.createMany({ data: [gasto, { ...gasto, anulado: true }] });
    await t.prisma.compra.create({ data: { ...ref, totalCentavos: 300, pagoQrCentavos: 300, metodoPago: 'qr' } });
    const { body } = await consultar(admin).expect(200);
    expect(body.totales).toEqual({ vendido: 1800, egresos: 500, flujo: 1700 });
    expect(body.cierres.find((c: { id: number }) => c.id === turno.id)).toMatchObject({
      fondo: 1500, esperadoQr: 1000, ventas: 1, vendido: 1800, ingresos: 3700, egresos: 500, saldoNeto: 3200,
    });
  });

  it('suma el QR guardado al esperado y al contado sin alterar la diferencia física', async () => {
    const caja = await t.prisma.cajaTurno.create({ data: {
      usuarioId: uno.id, abiertaEn: new Date('2026-12-13T05:21:00'), cerradaEn: new Date('2026-12-14T06:30:00'),
      montoInicialCentavos: 30000, montoInicialQrCentavos: 10000, esperadoCentavos: 38800,
      esperadoQrCentavos: 15000, contadoCentavos: 50000, diferenciaCentavos: 11200,
    } });
    const { body } = await consultar(admin, '&q=' + caja.id).expect(200);
    expect(body.cierres[0]).toMatchObject({ fondo: 40000, esperado: 53800, esperadoQr: 15000, contado: 65000, diferencia: 11200 });

    await t.prisma.cajaTurno.update({ where: { id: caja.id }, data: {
      esperadoCentavos: 15600, contadoCentavos: 15600, esperadoQrCentavos: 13200, diferenciaCentavos: 0,
    } });
    const cuadrada = await consultar(admin, '&q=' + caja.id).expect(200);
    expect(cuadrada.body.cierres[0]).toMatchObject({ esperado: 28800, contado: 28800, diferencia: 0 });
  });

  it('exporta el reporte filtrado en PDF y Excel', async () => {
    for (const formato of ['pdf', 'excel']) {
      await t.http().get(ruta + '/exportar?' + periodo + '&resultado=faltante&formato=' + formato)
        .set('Authorization', 'Bearer ' + admin).expect(200)
        .expect('Content-Type', formato === 'pdf' ? /pdf/ : /spreadsheetml/);
    }
  });
});
