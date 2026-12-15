import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

type Fila = {
  id: number;
  codigo: string;
  existencia: number;
  equivalenteDe: string | null;
  repuesto?: { parte: string; oem: string; marca: string; ubicacion: string; compatibles: { vehiculo: string; coincide: boolean }[] };
};

// Caso del diagnóstico de mostrador: el cliente trae W11102, que es un código equivalente de una
// pieza agotada (FA-001). La equivalente con stock (FA-002) debe salir debajo, con su estante y
// el vehículo compatible, para un vendedor que solo tiene permisos de venta y cotización.
describe('Mostrador de Repuestos: equivalentes, compatibilidad y stock al cotizar', () => {
  let t: AppDePrueba;
  let vendedor: string;
  let fa001: number;
  let fa002: number;

  beforeAll(async () => {
    t = await crearAppDePrueba({ rubro: 'REPUESTOS' });
    await t.login('admin', CLAVE_ADMIN);
    vendedor = (await t.crearUsuario('vendedor-mostrador', ['nueva_venta', 'cotizaciones'])).token;
    const volvo = await t.prisma.versionVehiculo.create({ data: { etiqueta: 'Volvo FH 420 D13A 2012-2018', motor: 'D13A', desde: 2012, hasta: 2018 } });
    await t.prisma.versionVehiculo.create({ data: { etiqueta: 'Scania R420 DC12 2008-2013', motor: 'DC12' } });
    const marca = await t.prisma.marca.create({ data: { nombre: 'MarcaB' } });
    const estante = (nombre: string) => t.prisma.ubicacion.create({ data: { nombre } });
    const ficha = async (codigo: string, existencia: number, datos: { parte: string; ubicacion: string; referencias: string[]; vehiculos: string[] }) => {
      const p = await t.crearProducto({ existencia, codigo, precio: 13000 });
      const u = await estante(datos.ubicacion);
      await t.prisma.productoRepuesto.update({
        where: { productoId: p.id },
        data: {
          parte: datos.parte,
          oem: '21707134',
          marcaId: marca.id,
          ubicacionId: u.id,
          referencias: { create: datos.referencias.map((codigo) => ({ codigo })) },
          aplicaciones: { create: datos.vehiculos.map((vehiculo) => ({ vehiculo })) },
        },
      });
      return p.id;
    };
    fa001 = await ficha('FA-001', 0, { parte: 'LF3000', ubicacion: 'Estante B2', referencias: ['P550779', 'W11102'], vehiculos: [volvo.etiqueta] });
    fa002 = await ficha('FA-002', 3, { parte: 'P550779', ubicacion: 'Estante C1', referencias: ['LF3000'], vehiculos: [volvo.etiqueta, 'Scania R420 DC12 2008-2013'] });
  });
  afterAll(() => t.cerrar());

  const auth = () => ({ Authorization: `Bearer ${vendedor}` });
  const buscar = async (ruta: 'ventas' | 'cotizaciones', q: string) =>
    (await t.http().get(`/api/${ruta}/productos?q=${encodeURIComponent(q)}`).set(auth()).expect(200)).body as Fila[];

  it.each(['ventas', 'cotizaciones'] as const)('en %s, W11102 muestra la pieza agotada y debajo su equivalente con stock', async (ruta) => {
    const filas = await buscar(ruta, 'W11102');
    expect(filas.map((f) => f.codigo)).toEqual(['FA-001', 'FA-002']);
    expect(filas[0]).toMatchObject({ existencia: 0, equivalenteDe: null, repuesto: { ubicacion: 'Estante B2' } });
    expect(filas[1]).toMatchObject({
      id: fa002,
      existencia: 3,
      equivalenteDe: 'FA-001',
      repuesto: { parte: 'P550779', oem: '21707134', marca: 'MarcaB', ubicacion: 'Estante C1' },
    });
    expect(filas[1].repuesto!.compatibles.map((c) => c.vehiculo)).toContain('Volvo FH 420 D13A 2012-2018');
  });

  it('marca el vehículo que coincide con lo escrito', async () => {
    const filas = await buscar('ventas', 'volvo d13');
    const fila = filas.find((f) => f.id === fa002)!;
    expect(fila.repuesto!.compatibles).toEqual(
      expect.arrayContaining([
        { vehiculo: 'Volvo FH 420 D13A 2012-2018', coincide: true },
        { vehiculo: 'Scania R420 DC12 2008-2013', coincide: false },
      ]),
    );
  });

  it('si ya aparecen las dos (por el OEM), no repite la equivalente', async () => {
    const filas = await buscar('ventas', '21707134');
    expect(filas.filter((f) => f.id === fa002)).toHaveLength(1);
    expect(filas.every((f) => f.equivalenteDe === null)).toBe(true);
  });

  it('la cotización informa el stock de cada línea para avisar antes de cobrar', async () => {
    const cliente = await t.prisma.cliente.findFirstOrThrow();
    await t.http().post('/api/cotizaciones').set(auth()).send({
      clienteId: cliente.id,
      dias: 5,
      borrador: false,
      observaciones: '',
      items: [
        { tipo: 'producto', productoId: fa001, cantidad: 1, precioEsperado: '130' },
        { tipo: 'producto', productoId: fa002, cantidad: 2, precioEsperado: '130' },
      ],
    }).expect(201);
    const [doc] = (await t.http().get('/api/cotizaciones').set(auth()).expect(200)).body;
    expect(doc.detalles.map((d: { productoId: number; existencia: number }) => [d.productoId, d.existencia])).toEqual([
      [fa001, 0],
      [fa002, 3],
    ]);
    expect(doc.detalles[0]).not.toHaveProperty('producto');
  });
});

describe('Mostrador de Farmacia: el buscador no cambia', () => {
  let t: AppDePrueba;
  let admin: string;
  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  it('no agrega equivalentes ni datos de repuesto', async () => {
    const p = await t.crearProducto({ existencia: 5, codigo: 'FARM-1' });
    const filas = (await t.http().get('/api/ventas/productos?q=FARM-1').set({ Authorization: `Bearer ${admin}` }).expect(200)).body;
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ id: p.id, equivalenteDe: null, coincidenciaExacta: true });
    expect(filas[0]).not.toHaveProperty('repuesto');
  });
});
