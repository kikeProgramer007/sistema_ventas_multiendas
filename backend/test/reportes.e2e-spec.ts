import ExcelJS from 'exceljs';
import { crearAppDePrueba, CLAVE_ADMIN, diasDesdeHoy, type AppDePrueba } from './utils/app-de-prueba.js';

// Reportes: hora pico, rotación, ventas por mes y vencimientos en Excel.
describe('Reportes', () => {
  let t: AppDePrueba;
  let admin: string;
  const hoy = diasDesdeHoy(0);
  const hace29 = diasDesdeHoy(-29);

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const get = (ruta: string, token = admin) => t.http().get(ruta).set('Authorization', `Bearer ${token}`);
  const vender = (productoId: number, cantidad: number) =>
    t.http().post('/api/ventas').set('Authorization', `Bearer ${admin}`).send({ items: [{ tipo: 'producto', productoId, cantidad }] }).expect(201);

  it('hora pico: agrupa por hora y por día de la semana', async () => {
    const p = await t.crearProducto({ existencia: 100 });
    await vender(p.loteId, 1);
    await vender(p.loteId, 1);
    const r = (await get(`/api/reportes/horas?desde=${hoy}&hasta=${hoy}`).expect(200)).body;
    const horaActual = new Date().getHours();
    expect(r.totalVentas).toBe(2);
    expect(r.pico).toMatchObject({ hora: horaActual, ventas: 2 });
    expect(r.matriz).toHaveLength(7);
    expect(r.matriz.flat().reduce((s: number, n: number) => s + n, 0)).toBe(2);
  });

  it('rotación: unidades por día, días de stock y compra sugerida', async () => {
    const rapido = await t.crearProducto({ existencia: 40, codigo: 'ROT-RAPIDO' });
    const lento = await t.crearProducto({ existencia: 40, codigo: 'ROT-LENTO' });
    await vender(rapido.loteId, 30); // en 30 días -> 1 por día; quedan 10 -> 10 días de stock
    await vender(lento.loteId, 3);
    const r = (await get(`/api/reportes/rotacion?desde=${hace29}&hasta=${hoy}&objetivo=30`).expect(200)).body;
    const fila = r.productos.find((p: { codigo: string }) => p.codigo === 'ROT-RAPIDO');
    expect(fila).toMatchObject({ unidades: 30, porDia: 1, stock: 10, diasStock: 10, sugerido: 20 });
    const codigos = r.productos.map((p: { codigo: string }) => p.codigo);
    expect(codigos.indexOf('ROT-RAPIDO')).toBeLessThan(codigos.indexOf('ROT-LENTO'));

    const xlsx = await get(`/api/reportes/rotacion/excel?desde=${hace29}&hasta=${hoy}`).buffer(true).expect(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
  });

  it('ventas por mes: el mes actual suma lo vendido; la ganancia solo para el administrador', async () => {
    const anio = new Date().getFullYear();
    const r = (await get(`/api/reportes/mensual?anio=${anio}`).expect(200)).body;
    const mes = r.meses[new Date().getMonth()];
    expect(mes.ventas).toBeGreaterThan(0);
    expect(r.totales.total).toBe(mes.total);
    expect(mes.ganancia).toBeDefined();

    const sinArqueo = (await t.crearUsuario('reportes', ['ventas'])).token;
    const r2 = (await get(`/api/reportes/mensual?anio=${anio}`, sinArqueo).expect(200)).body;
    expect(r2.meses[new Date().getMonth()].ganancia).toBeUndefined();
    // Aunque tenga el permiso de arqueo: la ganancia es solo para el administrador.
    const conArqueo = (await t.crearUsuario('reportes-arqueo', ['ventas', 'arqueo'])).token;
    const r3 = (await get(`/api/reportes/mensual?anio=${anio}`, conArqueo).expect(200)).body;
    expect(r3.meses[new Date().getMonth()].ganancia).toBeUndefined();

    await get(`/api/reportes/mensual/pdf?anio=${anio}`).expect(200).expect('Content-Type', 'application/pdf');
  });

  it('vencimientos en Excel ya no lista lotes', async () => {
    const res = await get('/api/reportes/vencimientos/excel')
      .buffer(true)
      .parse((r, cb) => {
        const partes: Buffer[] = [];
        r.on('data', (c: Buffer) => partes.push(c));
        r.on('end', () => cb(null, Buffer.concat(partes)));
      })
      .expect(200);
    const libro = new ExcelJS.Workbook();
    const datos = res.body as Buffer;
    await libro.xlsx.load(datos.buffer.slice(datos.byteOffset, datos.byteOffset + datos.byteLength) as ArrayBuffer);
    expect(libro.getWorksheet('Vencimientos')).toBeDefined();
    expect(libro.getWorksheet('Agotados y stock bajo')).toBeDefined();
  });

  it('productos vendidos: filtra productos o servicios; costo y ganancia solo para el administrador', async () => {
    const hoy = new Date().toLocaleDateString('en-CA');
    const p = await t.crearProducto({ existencia: 20, precio: 1500, costo: 1000, codigo: 'VEND-01' });
    const descripcion = 'Jarabe del reporte de vendidos';
    await t.prisma.producto.update({ where: { id: p.id }, data: { descripcion } });
    const servicio = (await t.http().post('/api/servicios').set('Authorization', `Bearer ${admin}`).send({ nombre: 'Curación reporte', precio: '20' }).expect(201)).body;
    await t.http().post('/api/ventas').set('Authorization', `Bearer ${admin}`)
      .send({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 2 }, { tipo: 'servicio', servicioId: servicio.id, precio: '20' }] }).expect(201);

    const base = `/api/reportes/productos-vendidos?desde=${hoy}&hasta=${hoy}`;
    const solo = (await get(`${base}&tipo=productos&q=${encodeURIComponent(descripcion)}`).expect(200)).body;
    const fila = solo.filas.find((f: { descripcion: string }) => f.descripcion.startsWith(descripcion));
    expect(solo.conGanancia).toBe(true);
    expect(solo.filas.every((f: { tipo: string }) => f.tipo === 'producto')).toBe(true);
    expect(fila).toMatchObject({ cantidad: 2, ventaNeta: '30.00', costo: '20.00', ganancia: '10.00' });

    const servicios = (await get(`${base}&tipo=servicios`).expect(200)).body;
    expect(servicios.filas).toEqual([expect.objectContaining({ descripcion: 'Curación reporte', tipo: 'servicio', cantidad: 1, ventaNeta: '20.00', costo: null, ganancia: null })]);

    // Sin ser administrador: sin costo ni ganancia.
    const vendedor = (await t.crearUsuario('reportes-vendidos', ['ventas'])).token;
    const sinGanancia = (await get(`${base}&tipo=servicios`, vendedor).expect(200)).body;
    expect(sinGanancia.conGanancia).toBe(false);
    expect(sinGanancia.filas[0]).not.toHaveProperty('ganancia');
    expect(sinGanancia.totales).not.toHaveProperty('costo');

    await get(`/api/reportes/productos-vendidos/exportar?desde=${hoy}&hasta=${hoy}&formato=pdf`).expect(200).expect('Content-Type', 'application/pdf');
    await get(`/api/reportes/productos-vendidos/exportar?desde=${hoy}&hasta=${hoy}&tipo=servicios&formato=excel`).expect(200);
  });

  it('reporte de ventas: una fila por venta, sin anuladas; filtra por usuario y forma de pago', async () => {
    const hoy = new Date().toLocaleDateString('en-CA');
    const cajera = await t.crearUsuario('cajera-detalle', ['nueva_venta', 'ventas']);
    const p = await t.crearProducto({ existencia: 20, precio: 1000 });
    const vender = (pago: object) =>
      t.http().post('/api/ventas').set('Authorization', `Bearer ${cajera.token}`).send({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 2 }], pago }).expect(201);
    const efectivo = (await vender({ metodo: 'efectivo' })).body;
    await vender({ metodo: 'mixto', qr: '5' });
    const anulada = (await vender({ metodo: 'qr' })).body;
    await t.http().post(`/api/ventas/${anulada.id}/anular`).set('Authorization', `Bearer ${admin}`).send({ tipo: 'Otro', descripcion: 'Prueba del reporte' });

    const base = `/api/reportes/detalle-ventas?desde=${hoy}&hasta=${hoy}&usuarioIds=${cajera.id}`;
    const r = (await get(base).expect(200)).body;
    expect(r.ventas.map((v: { pago: string }) => v.pago)).toEqual(['efectivo', 'mixto']);
    expect(r.ventas[0]).toMatchObject({ ticket: efectivo.id, usuario: 'cajera-detalle', efectivo: '20.00', qr: '0.00', descuento: '0.00', vendido: '20.00', costo: '12.00', ganancia: '8.00' });
    expect(r.totales).toEqual({ ventas: 2, efectivo: '35.00', qr: '5.00', descuento: '0.00', vendido: '40.00', costo: '24.00', ganancia: '16.00' });
    // Sin ser administrador: sin costo ni ganancia.
    const sinGanancia = (await get(base, cajera.token).expect(200)).body;
    expect(sinGanancia.conGanancia).toBe(false);
    expect(sinGanancia.ventas[0]).not.toHaveProperty('ganancia');
    expect(sinGanancia.totales).not.toHaveProperty('costo');
    expect((await get(`${base}&metodos=mixto`).expect(200)).body.ventas).toHaveLength(1);

    await get(`/api/reportes/detalle-ventas/exportar?desde=${hoy}&hasta=${hoy}&formato=pdf`).expect(200).expect('Content-Type', 'application/pdf');
    await get(`/api/reportes/detalle-ventas/exportar?desde=${hoy}&hasta=${hoy}&formato=excel`).expect(200);
  });
});
