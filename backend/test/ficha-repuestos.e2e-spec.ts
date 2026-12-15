import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

// Ficha de Repuestos: código de tienda correlativo, código de producto único, medidas, descripción del
// artículo y códigos de referencia separados por comas (cada uno se busca por separado).
describe('Ficha de Repuestos: códigos, medidas y descripción del artículo', () => {
  let t: AppDePrueba;
  let admin: string;
  let base: { tipoId: number; presentacionId: number };

  beforeAll(async () => {
    t = await crearAppDePrueba({ rubro: 'REPUESTOS' });
    admin = await t.login('admin', CLAVE_ADMIN);
    base = {
      tipoId: (await t.prisma.tipo.findFirstOrThrow()).id,
      presentacionId: (await t.prisma.presentacion.findFirstOrThrow()).id,
    };
  });
  afterAll(() => t.cerrar());

  const auth = () => ({ Authorization: `Bearer ${admin}` });
  const ficha = (cambios: Record<string, string> = {}) => ({
    marca: 'Fras-le',
    parte: '',
    oem: '',
    ubicacion: '',
    procedencia: '',
    referencias: '',
    aplicaciones: '',
    ...cambios,
  });
  const completa = ficha({
    parte: 'FJK-Q1',
    oem: '21707134',
    referencias: 'A76060, DSC6978, 550247, 583110901, A76060',
    medidas: 'DIAMETRO 127 MM.',
    articulo: 'Disco de freno ventilado delantero',
  });
  const crear = (codigo: string, repuesto: Record<string, string>) =>
    t
      .http()
      .post('/api/productos')
      .set(auth())
      .send({ ...base, codigo, descripcion: 'Disco de freno', precio: '100', stockMinimo: 1, repuesto });

  it('sugiere el siguiente código de tienda correlativo, sin tomar códigos de barras', async () => {
    expect((await t.http().get('/api/productos/siguiente-codigo').set(auth()).expect(200)).body).toEqual({ codigo: '0001' });
    await crear('0001', ficha()).expect(201);
    await crear('7791234567890', ficha()).expect(201);
    await crear('0002', ficha()).expect(201);
    expect((await t.http().get('/api/productos/siguiente-codigo').set(auth()).expect(200)).body).toEqual({ codigo: '0003' });
  });

  it('guarda medidas, descripción del artículo y cada código de referencia por separado', async () => {
    const r = await crear('0003', completa).expect(201);
    expect(r.body.repuesto).toMatchObject({ parte: 'FJK-Q1', medidas: 'DIAMETRO 127 MM.', articulo: 'Disco de freno ventilado delantero' });
    const refs = await t.prisma.referenciaRepuesto.findMany({ where: { productoId: r.body.id } });
    expect(refs.map((x) => x.codigo).sort()).toEqual(['550247', '583110901', 'A76060', 'DSC6978']);
  });

  it('el código de producto no se repite entre artículos activos', async () => {
    const r = await crear('0004', ficha({ parte: 'FJK-Q1' })).expect(409);
    expect(r.body.message).toContain('FJK-Q1');
    // Editar el mismo producto sin cambiar su código de producto sí se puede.
    const p = await t.prisma.producto.findFirstOrThrow({ where: { codigo: '0003' } });
    await t
      .http()
      .patch(`/api/productos/${p.id}`)
      .set(auth())
      .send({ ...base, codigo: '0003', descripcion: 'Disco de freno', precio: '110', stockMinimo: 1, repuesto: completa })
      .expect(200);
  });

  it.each(['0003', 'FJK-Q1', '21707134', 'DSC6978', '583110901'])('la caja, Cotizaciones y el catálogo lo encuentran por %s', async (q) => {
    for (const ruta of ['/api/ventas/productos', '/api/cotizaciones/productos']) {
      const filas = (await t.http().get(`${ruta}?q=${q}`).set(auth()).expect(200)).body as { codigo: string }[];
      expect(filas.map((f) => f.codigo)).toContain('0003');
    }
    const cat = (await t.http().get(`/api/cotizaciones/catalogo?q=${q}&conStock=0`).set(auth()).expect(200)).body;
    expect(cat.datos.map((f: { codigo: string }) => f.codigo)).toContain('0003');
  });

  it('la tarjeta del catálogo trae los códigos OEM y REF', async () => {
    const cat = (await t.http().get('/api/cotizaciones/catalogo?q=FJK-Q1&conStock=0').set(auth()).expect(200)).body;
    const tarjeta = cat.datos.find((f: { codigo: string }) => f.codigo === '0003');
    expect(tarjeta.codigos).toEqual(expect.arrayContaining([{ etiqueta: 'OEM', valor: '21707134' }, { etiqueta: 'REF', valor: 'DSC6978' }]));
    const detalle = (await t.http().get(`/api/cotizaciones/catalogo/${tarjeta.id}`).set(auth()).expect(200)).body;
    expect(detalle.repuesto).toMatchObject({ medidas: 'DIAMETRO 127 MM.', articulo: 'Disco de freno ventilado delantero' });
  });

  it('el Excel de productos trae las columnas de la ficha', async () => {
    const xlsx = (await t
      .http()
      .get('/api/productos/exportar?formato=excel')
      .set(auth())
      .buffer(true)
      .parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on('data', (p: Buffer) => partes.push(p));
        res.on('end', () => cb(null, Buffer.concat(partes)));
      })
      .expect(200)).body as Buffer;
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(xlsx as unknown as ArrayBuffer);
    const textos: string[] = [];
    for (const v of libro.worksheets[0].getSheetValues().flat()) if (typeof v === "string") textos.push(v);
    for (const t of ['Código de tienda', 'Código de producto', 'Código OEM', 'Código de referencia', 'Medidas internas', 'Descripción del artículo'])
      expect(textos).toContain(t);
    expect(textos).toContain('DIAMETRO 127 MM.');
  });
});
