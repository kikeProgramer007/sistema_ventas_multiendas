import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

type Pagina = { total: number; datos: { id: number; codigo: string; existencia: number }[] };
type Filtros = { categorias: { id: number; nombre: string }[]; filtros: { clave: string }[] };

// Nueva venta usa el mismo catálogo con imágenes que Cotizaciones, con el permiso de la caja.
describe.each(['REPUESTOS', 'FARMACIA'] as const)('Catálogo de la caja (%s)', (rubro) => {
  let t: AppDePrueba;
  let cajero: string;
  let id: number;

  beforeAll(async () => {
    t = await crearAppDePrueba({ rubro });
    await t.login('admin', CLAVE_ADMIN);
    cajero = (await t.crearUsuario('cajero-catalogo', ['nueva_venta'])).token;
    const tipo = await t.prisma.tipo.create({ data: { nombre: 'Filtros' } });
    const p = await t.crearProducto({ codigo: 'CAT-1', existencia: 3, precio: 4500 });
    await t.prisma.producto.update({ where: { id: p.id }, data: { tipoId: tipo.id } });
    id = p.id;
  });
  afterAll(() => t.cerrar());

  const auth = () => ({ Authorization: `Bearer ${cajero}` });

  it('el cajero ve el catálogo, sus filtros y la ficha sin el permiso de cotizaciones', async () => {
    const pagina = (await t.http().get('/api/ventas/catalogo?q=CAT-1').set(auth()).expect(200)).body as Pagina;
    expect(pagina.datos.map((d) => [d.codigo, d.existencia])).toEqual([['CAT-1', 3]]);
    const filtros = (await t.http().get('/api/ventas/catalogo/filtros').set(auth()).expect(200)).body as Filtros;
    expect(filtros.categorias.map((c) => c.nombre)).toContain('Filtros');
    // Farmacia no tiene filtros de vehículos: solo categorías y stock.
    if (rubro === 'FARMACIA') expect(filtros.filtros).toEqual([]);
    else expect(filtros.filtros.map((f) => f.clave)).toContain('vehiculo');
    await t.http().get(`/api/ventas/catalogo/${id}`).set(auth()).expect(200);
    // El catálogo de Cotizaciones sigue pidiendo su propio permiso.
    await t.http().get('/api/cotizaciones/catalogo').set(auth()).expect(403);
  });

  it('sin el permiso de vender no hay catálogo de la caja', async () => {
    const otro = (await t.crearUsuario('sin-caja-catalogo', ['clientes'])).token;
    await t.http().get('/api/ventas/catalogo').set({ Authorization: `Bearer ${otro}` }).expect(403);
  });
});
