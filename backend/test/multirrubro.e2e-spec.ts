import { it, expect } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN } from './utils/app-de-prueba.js';
import { sembrarDatosIniciales } from '../src/sistema/instalacion/datos-iniciales.js';

it.each(['FARMACIA', 'REPUESTOS'])('inicialización única y módulos de %s', async (rubro) => {
  const t = await crearAppDePrueba();
  try {
    const db = t.prisma;
    await db.cliente.deleteMany();
    await db.laboratorio.deleteMany();
    await db.tipo.deleteMany();
    await db.presentacion.deleteMany();
    await db.tienda.deleteMany();
    await db.usuario.deleteMany();
    await sembrarDatosIniciales(db);
    expect(await db.usuario.count()).toBe(0);
    const datos = {
      rubro,
      nombre: 'Ana',
      usuario: 'ana',
      clave: CLAVE_ADMIN,
      tienda: 'Central',
      telefono: '',
      direccion: 'Centro',
      nit: '',
    };
    await t.http().post('/api/tienda').send(datos).expect(201);
    await t.http().post('/api/tienda').send(datos).expect(409);
    const token = await t.login('ana', CLAVE_ADMIN, false);
    const auth = { Authorization: 'Bearer ' + token };
    await t
      .http()
      .get('/api/servicios')
      .set(auth)
      .expect(rubro === 'FARMACIA' ? 200 : 403);
    await t
      .http()
      .get('/api/cotizaciones')
      .set(auth)
      .expect(rubro === 'FARMACIA' ? 403 : 200);
    await t.http().put('/api/tienda').set(auth).send({ servicios: false, cotizaciones: true }).expect(200);
    await sembrarDatosIniciales(db);
    await t.http().get('/api/servicios').set(auth).expect(403);
    expect(await db.usuario.count()).toBe(1);
    expect(await db.auditoria.count()).toBe(2);
    expect(await db.usuarioTienda.count()).toBe(1);
    if (rubro === 'FARMACIA') return;
    expect(await db.laboratorio.count()).toBe(0);
    const repuesto = {
      marca: 'Marca',
      parte: 'P-1',
      oem: 'ABC',
      ubicacion: 'A1',
      procedencia: '',
      referencias: 'REF1, REF2',
      aplicaciones: 'Volvo FH, Scania',
    };
    const p = await t
      .http()
      .post('/api/productos')
      .set(auth)
      .send({
        tipoId: (await db.tipo.findFirstOrThrow()).id,
        presentacionId: (await db.presentacion.findFirstOrThrow()).id,
        codigo: 'PR-1',
        descripcion: 'Filtro',
        precio: '12',
        stockMinimo: 1,
        repuesto,
      })
      .expect(201);
    const id = p.body.id;
    expect(p.body.repuesto.oem).toBe('ABC');
    expect(p.body.laboratorio).toBeNull();
    expect(await db.productoFarmacia.count()).toBe(0);
    expect(await db.versionVehiculo.count()).toBe(2);
    const cambio = await t
      .http()
      .patch('/api/productos/' + id)
      .set(auth)
      .send({
        tipoId: p.body.tipo.id,
        presentacionId: p.body.presentacion.id,
        codigo: 'PR-1',
        descripcion: 'Filtro',
        precio: '12',
        stockMinimo: 1,
        repuesto: { ...repuesto, marca: 'Otra', ubicacion: '', aplicaciones: 'Volvo FH' },
      })
      .expect(200);
    expect(cambio.body.repuesto).toMatchObject({ marca: 'Otra', ubicacion: '', aplicaciones: 'Volvo FH' });
    expect(await db.aplicacionVehicular.count()).toBe(1);
    const version = { marca: 'Volvo', modelo: 'FH', motor: 'D13', desde: 2016, hasta: 2020, etiqueta: 'Volvo FH' };
    await t
      .http()
      .post('/api/vehiculos')
      .set(auth)
      .send({ ...version, hasta: 2010 })
      .expect(400);
    await t.http().post('/api/vehiculos').set(auth).send(version).expect(201);
    const versiones = await t.http().get('/api/vehiculos').set(auth).expect(200);
    expect(versiones.body.find((v: { etiqueta: string }) => v.etiqueta === 'Volvo FH').modelo.marca.nombre).toBe('Volvo');
    const borrador = {
      clienteId: (await db.cliente.findFirstOrThrow()).id,
      dias: 5,
      borrador: true,
      observaciones: '',
      items: [{ tipo: 'producto', productoId: id, cantidad: 1, precioEsperado: '12' }],
    };
    const opciones = { servicios: false, cotizaciones: true, sinStock: false, vehiculos: false, diasCotizacion: 10 };
    await t.http().put('/api/tienda').set(auth).send(opciones).expect(200);
    await t.http().get('/api/vehiculos').set(auth).expect(403);
    await t.http().post('/api/cotizaciones').set(auth).send(borrador).expect(409);
    await t
      .http()
      .put('/api/tienda')
      .set(auth)
      .send({ ...opciones, vehiculos: true, sinStock: true })
      .expect(200);
    const creado = await t.http().post('/api/cotizaciones').set(auth).send(borrador).expect(201);
    const editar = { id: creado.body.id, revision: creado.body.revision };
    await t
      .http()
      .post('/api/cotizaciones')
      .set(auth)
      .send({ ...borrador, editar, observaciones: 'Nuevo' })
      .expect(201);
    await t
      .http()
      .post('/api/cotizaciones')
      .set(auth)
      .send({ ...borrador, editar })
      .expect(409);
    const busqueda = await t.http().get('/api/cotizaciones/productos?q=REF2').set(auth).expect(200);
    expect(busqueda.body[0].id).toBe(id);
    const c = await t
      .http()
      .post('/api/cotizaciones')
      .set(auth)
      .send({
        dias: 7,
        observaciones: '',
        borrador: false,
        clienteId: (await db.cliente.findFirstOrThrow()).id,
        items: [{ tipo: 'producto', productoId: id, cantidad: 2, precioEsperado: '12', descuento: '1' }],
      })
      .expect(201);
    expect(c.body.totalCentavos).toBe(2300);
    expect(await db.venta.count()).toBe(0);
    const ruta = '/api/cotizaciones/' + c.body.id;
    await t
      .http()
      .post(ruta + '/estado')
      .set(auth)
      .send({ estado: 'APROBADA' })
      .expect(201);
    const cobrar = () =>
      t
        .http()
        .post(ruta + '/venta')
        .set(auth)
        .send({ pago: { metodo: 'qr' } });
    await cobrar().expect(409);
    await t.login('ana', CLAVE_ADMIN);
    await cobrar().expect(409);
    await t.crearLote(id, { existencia: 3 });
    await cobrar().expect(201);
    await cobrar().expect(409);
    expect(await db.venta.count()).toBe(1);
    expect(await t.stock(id)).toBe(1);
    const resumen = await t.http().get('/api/cotizaciones/resumen').set(auth).expect(200);
    expect(resumen.body).toContainEqual({ estado: 'CONVERTIDA', cantidad: 1, centavos: 2300 });
  } finally {
    await t.cerrar();
  }
});
