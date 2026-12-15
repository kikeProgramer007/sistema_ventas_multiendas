import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

type Pagina = { total: number; paginas: number; datos: { id: number; codigo: string; fabricante: string; categoria: string; imagen: string | null }[] };
type Filtros = { categorias: { id: number; nombre: string }[]; filtros: { clave: string; opciones: { valor: string; texto: string; padre?: string }[] }[] };

// Catálogo con imágenes de Cotizaciones en una tienda de repuestos de camiones: el vendedor filtra
// por marca del repuesto, marca / modelo / motor del camión, ubicación, categoría y stock.
describe('Catálogo de Cotizaciones con filtros de repuestos', () => {
  let t: AppDePrueba;
  let vendedor: string;
  const ids: Record<string, number> = {};

  beforeAll(async () => {
    t = await crearAppDePrueba({ rubro: 'REPUESTOS' });
    await t.login('admin', CLAVE_ADMIN);
    vendedor = (await t.crearUsuario('vendedor-catalogo', ['cotizaciones'])).token;
    const volvo = await t.prisma.marcaVehiculo.create({ data: { nombre: 'Volvo' } });
    const scania = await t.prisma.marcaVehiculo.create({ data: { nombre: 'Scania' } });
    const fh = await t.prisma.modeloVehiculo.create({ data: { nombre: 'FH', marcaId: volvo.id } });
    const r = await t.prisma.modeloVehiculo.create({ data: { nombre: 'R420', marcaId: scania.id } });
    await t.prisma.versionVehiculo.create({ data: { etiqueta: 'Volvo FH D13A', modeloId: fh.id, motor: 'D13A' } });
    await t.prisma.versionVehiculo.create({ data: { etiqueta: 'Scania R420 DC12', modeloId: r.id, motor: 'DC12' } });
    const fleetguard = await t.prisma.marca.create({ data: { nombre: 'Fleetguard' } });
    const donaldson = await t.prisma.marca.create({ data: { nombre: 'Donaldson' } });
    const estante = await t.prisma.ubicacion.create({ data: { nombre: 'Estante A1' } });
    const frenos = await t.prisma.tipo.create({ data: { nombre: 'Frenos' } });
    const pieza = async (codigo: string, existencia: number, marcaId: number, vehiculo: string, tipoId?: number) => {
      const p = await t.crearProducto({ codigo, existencia, precio: 10000 });
      if (tipoId) await t.prisma.producto.update({ where: { id: p.id }, data: { tipoId } });
      await t.prisma.productoRepuesto.update({
        where: { productoId: p.id },
        data: { marcaId, ubicacionId: codigo === 'C-1' ? estante.id : null, aplicaciones: { create: [{ vehiculo }] } },
      });
      ids[codigo] = p.id;
    };
    await pieza('C-1', 4, fleetguard.id, 'Volvo FH D13A');
    await pieza('C-2', 0, donaldson.id, 'Volvo FH D13A', frenos.id);
    await pieza('C-3', 2, donaldson.id, 'Scania R420 DC12');
  });
  afterAll(() => t.cerrar());

  const auth = () => ({ Authorization: `Bearer ${vendedor}` });
  const pagina = async (filtros: string) => (await t.http().get('/api/cotizaciones/catalogo?' + filtros).set(auth()).expect(200)).body as Pagina;
  const codigos = (p: Pagina) => p.datos.map((d) => d.codigo).sort();

  it('ofrece categorías y los filtros del rubro, con el modelo ligado a su marca de vehículo', async () => {
    const f = (await t.http().get('/api/cotizaciones/catalogo/filtros').set(auth()).expect(200)).body as Filtros;
    expect(f.categorias.map((c) => c.nombre)).toContain('Frenos');
    expect(f.filtros.map((x) => x.clave)).toEqual(['marca', 'vehiculo', 'modelo', 'motor', 'ubicacion']);
    const modelo = f.filtros.find((x) => x.clave === 'modelo')!;
    const volvo = f.filtros.find((x) => x.clave === 'vehiculo')!.opciones.find((o) => o.texto === 'Volvo')!;
    expect(modelo.opciones.find((o) => o.texto === 'FH')).toMatchObject({ padre: volvo.valor });
    expect(f.filtros.find((x) => x.clave === 'motor')!.opciones.map((o) => o.texto)).toEqual(['D13A', 'DC12']);
  });

  it('filtra por marca, vehículo, motor, ubicación, categoría y stock', async () => {
    const f = (await t.http().get('/api/cotizaciones/catalogo/filtros').set(auth()).expect(200)).body as Filtros;
    const valor = (clave: string, texto: string) => f.filtros.find((x) => x.clave === clave)!.opciones.find((o) => o.texto === texto)!.valor;
    expect(codigos(await pagina('marca=' + valor('marca', 'Donaldson')))).toEqual(['C-2', 'C-3']);
    expect(codigos(await pagina('vehiculo=' + valor('vehiculo', 'Volvo')))).toEqual(['C-1', 'C-2']);
    expect(codigos(await pagina('modelo=' + valor('modelo', 'R420')))).toEqual(['C-3']);
    expect(codigos(await pagina('motor=D13A&conStock=1'))).toEqual(['C-1']);
    expect(codigos(await pagina('ubicacion=' + valor('ubicacion', 'Estante A1')))).toEqual(['C-1']);
    expect(codigos(await pagina('categoria=' + f.categorias.find((c) => c.nombre === 'Frenos')!.id))).toEqual(['C-2']);
    expect(codigos(await pagina('q=C-3'))).toEqual(['C-3']);
  });

  it('pagina y devuelve los datos de la tarjeta', async () => {
    const p = await pagina('porPagina=4&orden=stock');
    expect(p.total).toBe(3);
    expect(p.datos[0]).toMatchObject({ codigo: 'C-1', fabricante: 'Fleetguard', imagen: null, existencia: 4 });
    expect(p.datos[0]).toHaveProperty('stockMinimo');
    expect((await pagina('porPagina=4&pagina=2')).datos).toEqual([]);
  });

  it('Ver información trae la ficha del repuesto con sus vehículos', async () => {
    const f = (await t.http().get('/api/cotizaciones/catalogo/' + ids['C-1']).set(auth()).expect(200)).body;
    expect(f).toMatchObject({ codigo: 'C-1', fabricante: 'Fleetguard', existencia: 4, repuesto: { marca: 'Fleetguard', ubicacion: 'Estante A1' } });
    expect(f.repuesto.compatibles.map((c: { vehiculo: string }) => c.vehiculo)).toEqual(['Volvo FH D13A']);
    await t.http().get('/api/cotizaciones/catalogo/999999').set(auth()).expect(404);
  });

  it('rechaza parámetros fuera de rango', async () => {
    await t.http().get('/api/cotizaciones/catalogo?porPagina=500').set(auth()).expect(400);
  });
});
