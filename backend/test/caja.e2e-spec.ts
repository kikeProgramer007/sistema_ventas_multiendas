import { vi } from 'vitest';
import { DocumentoCarta } from '../src/shared/utilidades/pdf/documento-carta.js';
import { crearAppDePrueba, CLAVE_ADMIN, diasDesdeHoy, type AppDePrueba } from './utils/app-de-prueba.js';

// Arqueo de caja: totales del día, ganancia, efectivo/QR y servicios.
describe('Arqueo de caja', () => {
  let t: AppDePrueba;
  let admin: string;
  const hoy = diasDesdeHoy(0);

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const vender = (body: object, token = admin) => t.http().post('/api/ventas').set('Authorization', `Bearer ${token}`).send(body).expect(201);
  const arqueo = (query = '', token = admin) => t.http().get(`/api/caja/arqueo?fecha=${hoy}${query}`).set('Authorization', `Bearer ${token}`);

  it('calcula ventas, ganancia, efectivo, QR y servicios del día', async () => {
    // Precio Bs 10.00, costo Bs 6.00 -> ganancia 4.00 por unidad
    const p = await t.crearProducto({ existencia: 50, precio: 1000, costo: 600 });
    const servicio = await t.prisma.servicio.create({ data: { nombre: 'Curación', precioCentavos: 2000 } });
    const vendedora = await t.crearUsuario('vendedora', ['nueva_venta']);

    // 1) 3 unidades en efectivo con Bs 2 de descuento: 28.00 (costo 18 -> ganancia 10)
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 3, descuento: '2' }] });
    // 2) 1 unidad + curación 20.00 por QR: 30.00 (ganancia de producto 4; el servicio no suma a ganancia)
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }, { tipo: 'servicio', servicioId: servicio.id, precio: '20' }], pago: { metodo: 'qr' } }, vendedora.token);
    // 3) 2 unidades mixto: 20.00 (QR 5, efectivo 15) -> ganancia 8
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 2 }], pago: { metodo: 'mixto', qr: '5' } });
    // 4) venta anulada: no suma
    const anulada = (await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 5 }] })).body;
    await t.http().post(`/api/ventas/${anulada.id}/anular`).set('Authorization', `Bearer ${admin}`).send({ tipo: 'Otro', descripcion: 'Error de cobro' }).expect(200);

    const a = (await arqueo().expect(200)).body;
    expect(a).toMatchObject({
      ventas: 3,
      unidades: 6,
      total: '78.00',
      productos: '58.00',
      servicios: '20.00',
      descuentos: '2.00',
      efectivo: '43.00',
      qr: '35.00',
      costo: '36.00',
      gananciaProductos: '22.00',
      ganancia: '22.00',
      margen: 37.9,
      lineasSinCosto: 0,
      anuladas: { cantidad: 1, total: '50.00' },
    });
    expect(a.porServicio).toEqual([{ nombre: 'Curación', cantidad: 1, total: '20.00' }]);
    expect(a.porVendedor.map((v: { nombre: string; total: string }) => [v.nombre, v.total])).toEqual([
      ['Administrador', '48.00'],
      ['vendedora', '30.00'],
    ]);

    // Filtrado por vendedor: 1 producto (ganancia 4) + servicio 20 (no entra en ganancia)
    const soloElla = (await arqueo(`&usuarioId=${vendedora.id}`).expect(200)).body;
    expect(soloElla).toMatchObject({ ventas: 1, total: '30.00', qr: '30.00', efectivo: '0.00', ganancia: '4.00', servicios: '20.00' });
  });

  it('avisa cuando se vendió un producto sin precio de compra', async () => {
    const p = await t.crearProducto({ existencia: 5, precio: 500, costo: 0 });
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }] });
    const a = (await arqueo().expect(200)).body;
    expect(a.lineasSinCosto).toBe(1);
  });

  it('incluye en el PDF los mismos importes que los detalles de pantalla', async () => {
    const tabla = vi.spyOn(DocumentoCarta.prototype, 'tabla');
    try {
      const res = await t.http().get(`/api/caja/arqueo/pdf?fecha=${hoy}&contado=100`).set('Authorization', `Bearer ${admin}`).expect(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      const { body } = await t.http().get(`/api/caja/arqueo/detalle?fecha=${hoy}&tipo=ventas`)
        .set('Authorization', `Bearer ${admin}`).expect(200);
      expect(body.filas.length).toBeGreaterThan(0);
      const pagos = [['0.00', '28.00'], ['30.00', '0.00'], ['5.00', '15.00'], ['0.00', '5.00']];
      expect(tabla).toHaveBeenCalledWith(expect.any(Array),
        body.filas.map((v: string[], i: number) => [v[0], v[1], ...pagos[i], v[5]]), ['Total', '', '35.00', '48.00', body.total]);
      expect(tabla).toHaveBeenCalledWith(expect.any(Array),
        [['Productos', '63.00'], ['Servicios', '20.00']], ['Total vendido', body.total]);
      expect(tabla.mock.calls.map(([columnas]) => columnas[0].titulo)).toEqual(['Tipo', 'Ticket']);
    } finally {
      tabla.mockRestore();
    }
  });

  it('muestra únicamente los movimientos de la caja elegida junto al ticket', async () => {
    const turno = await t.prisma.cajaTurno.findFirstOrThrow({ where: { usuario: { usuario: 'admin' } } });
    const servicio = await t.prisma.servicio.create({ data: { nombre: 'Consulta', precioCentavos: 3000 } });
    await vender({ items: [{ tipo: 'servicio', servicioId: servicio.id, precio: '30' }], pago: { metodo: 'qr' } });
    const proveedor = await t.prisma.proveedor.create({ data: { nombre: 'Distribuidora Demo' } });
    await t.prisma.compra.create({ data: {
      turnoId: turno.id, usuarioId: turno.usuarioId, proveedorId: proveedor.id, metodoPago: 'qr',
      pagoQrCentavos: 2000, totalCentavos: 2000,
    } });
    const ref = { turnoId: turno.id, usuarioId: turno.usuarioId, metodo: 'efectivo' };
    await t.prisma.otroIngreso.create({ data: { ...ref, categoriaId: (await t.prisma.categoriaIngreso.findFirstOrThrow()).id,
      descripcion: 'Cambio para el turno', montoCentavos: 1500 } });
    await t.prisma.gasto.create({ data: { ...ref, categoriaId: (await t.prisma.categoriaGasto.findFirstOrThrow()).id,
      descripcion: 'Envío de pedido', montoCentavos: 1000 } });
    const tabla = vi.spyOn(DocumentoCarta.prototype, 'tabla');
    try {
      const res = await t.http().get(`/api/caja/arqueo/pdf?fecha=${hoy}&turnoId=${turno.id}&contado=53`)
        .set('Authorization', `Bearer ${admin}`).expect(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      expect(tabla.mock.calls.map(([, , pie]) => pie?.at(-1))).toEqual(['83.00', '83.00', '15.00', '10.00', '20.00']);
      expect(tabla.mock.calls[1][2]).toEqual(['Total', '', '35.00', '48.00', '83.00']);
      expect(tabla.mock.calls[2][1][0][1]).toContain('Cambio para el turno');
      expect(tabla.mock.calls[3][1][0][1]).toContain('Envío de pedido');
      expect(tabla.mock.calls[4][1][0][1]).toBe('Distribuidora Demo');
    } finally {
      tabla.mockRestore();
    }
  });

  it('sin el permiso "arqueo" no entra (aunque pueda vender y ver el historial)', async () => {
    const cajero = (await t.crearUsuario('cajero', ['nueva_venta', 'ventas'])).token;
    await arqueo('', cajero).expect(403);
  });
});
