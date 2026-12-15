import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

describe('Importar productos desde Excel', () => {
  let t: AppDePrueba;
  let admin: string;
  let existente: { id: number; loteId: number };

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    existente = await t.crearProducto({ existencia: 0, codigo: 'EXIST-1', precio: 1000 });
  });
  afterAll(() => t.cerrar());

  const auth = () => ({ Authorization: `Bearer ${admin}` });
  const descargar = async (url: string) =>
    (await t.http().get(url).set({ Authorization: `Bearer ${admin}` }).buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (p: Buffer) => partes.push(p));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    }).expect(200)).body as Buffer;

  /** Toma la plantilla del sistema, borra el ejemplo y escribe las filas dadas. */
  async function archivo(filas: (string | number | Date | null)[][]) {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await descargar('/api/productos/importar/plantilla')) as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Productos')!;
    hoja.spliceRows(2, 1);
    filas.forEach((f, i) => (hoja.getRow(i + 2).values = f));
    return Buffer.from(await libro.xlsx.writeBuffer());
  }
  const subir = (ruta: string, datos: Buffer) =>
    t.http().post(ruta).set({ ...auth(), 'Content-Type': 'application/octet-stream' }).send(datos);

  it('la plantilla trae los títulos, un ejemplo e instrucciones', async () => {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await descargar('/api/productos/importar/plantilla')) as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Productos')!;
    expect(hoja.getRow(1).getCell(1).value).toBe('Código *');
    expect(hoja.getRow(2).getCell(2).text).toContain('EJEMPLO');
    expect(libro.getWorksheet('Instrucciones')).toBeTruthy();
    // Con los productos actuales, para actualizarlos
    const con = new ExcelJS.Workbook();
    await con.xlsx.load((await descargar('/api/productos/importar/plantilla?productos=1')) as unknown as ArrayBuffer);
    expect(con.getWorksheet('Productos')!.getRow(2).getCell(1).value).toBe('EXIST-1');
  });

  it('revisa sin guardar: crea, actualiza, errores y catálogos nuevos', async () => {
    const xlsx = await archivo([
      ['NUEVO-1', 'Ibuprofeno 400 mg', 'Antiinflamatorio Nuevo', 'Caja', 'Lab Importado', 0.4, 0.8, 3, 'Blister', 20, 12.5, 100],
      ['EXIST-1', '', '', '', '', '', 15],
      ['MAL-1', 'Sin precio', 'Analgésico', 'Caja', 'X', '', null],
      ['NUEVO-1', 'Repetido', 'A', 'B', 'C', '', 1],
      [7791234567890, 'Código numérico', 'Antiinflamatorio nuevo', 'Caja', 'Lab Importado', '', '3,50', '', '', '', 2],
      ['MAL-2', 'Empaque raro', 'Analgésico', 'Caja', 'X', '', 1, '', 'Caja', 10, 5],
    ]);
    const r = (await subir('/api/productos/importar/revisar', xlsx).expect(200)).body;
    expect(r.resumen).toMatchObject({ total: 6, crear: 1, actualizar: 1, error: 4, conStock: 1 });
    expect(r.catalogosNuevos.tipos).toEqual(['Antiinflamatorio Nuevo']);
    expect(r.catalogosNuevos.laboratorios).toEqual(['Lab Importado']);
    const fila = (n: number) => r.filas.find((f: { fila: number }) => f.fila === n);
    expect(fila(2)).toMatchObject({ accion: 'crear', stock: { cantidad: 100, costo: '0.40' } });
    expect(fila(3)).toMatchObject({ accion: 'actualizar', cambios: ['Precio 10.00 → 15.00'] });
    expect(fila(4).errores).toContain('Falta Precio venta (Bs)');
    expect(fila(5).errores[0]).toContain('Código repetido');
    expect(fila(6).codigo).toBe('7791234567890');
    expect(fila(6).errores[0]).toContain('unidades del empaque deben ser más de 1');
    expect(fila(7).errores[0]).toContain('Empaque no válido: "Caja"');
    // No guardó nada
    expect((await t.http().get('/api/productos?q=NUEVO-1').set(auth()).expect(200)).body.total).toBe(0);
  });

  it('importa las filas válidas y suma el stock inicial', async () => {
    const xlsx = await archivo([
      ['NUEVO-1', 'Ibuprofeno 400 mg', 'Antiinflamatorio Nuevo', 'Caja', 'Lab Importado', 0.4, 0.8, 3, 'Blíster', 20, 12.5, 100],
      ['EXIST-1', '', '', '', '', '', 15],
      ['MAL-1', 'Sin precio', 'Analgésico', 'Caja', 'X', '', null],
    ]);
    const r = (await subir('/api/productos/importar', xlsx).expect(200)).body;
    expect(r).toMatchObject({ creados: 1, actualizados: 1, omitidos: 1, lotes: 1 });
    const { datos } = (await t.http().get('/api/productos?q=NUEVO-1').set(auth()).expect(200)).body;
    expect(datos[0]).toMatchObject({ descripcion: 'Ibuprofeno 400 mg', precio: '0.80', precioTira: '12.50', existencia: 100, unidadesPorTira: 20, empaque: 'BLISTER' });
    expect((await t.http().get(`/api/productos/${existente.id}`).set(auth()).expect(200)).body.precio).toBe('15.00');
    // El stock de la carga inicial queda en un lote (con su costo), no "suelto".
    const lotes = await t.prisma.lote.findMany({ where: { productoId: datos[0].id } });
    expect(lotes).toHaveLength(1);
    expect(lotes[0]).toMatchObject({ existencia: 100, costoCentavos: 40 });
  });

  it('permite cargar stock tras vender servicios y protege cada producto al reimportar', async () => {
    const servicio = await t.prisma.servicio.create({ data: { nombre: 'Consulta', precioCentavos: 1000 } });
    await t.http().post('/api/ventas').set(auth()).send({
      items: [{ tipo: 'servicio', servicioId: servicio.id, precio: '10.00' }],
    }).expect(201);
    const xlsx = await archivo([
      ['EXIST-1', '', '', '', '', '', 16, '', '', '', '', 50],
      ['NUEVO-1', '', '', '', '', '', 2, '', '', '', '', 500],
      ['NUEVO-2', 'Producto nuevo', 'Tipo', 'Caja', 'Lab', 1, 2, '', '', '', '', 10],
    ]);
    const revisar = async () => (await subir('/api/productos/importar/revisar', xlsx).expect(200)).body;
    const r = await revisar();
    expect(r.resumen).toMatchObject({ crear: 1, actualizar: 2, conStock: 2, stockOmitido: 1 });
    expect(r.filas[1].stock).toBeNull();
    await subir('/api/productos/importar', xlsx).expect(200);
    expect(await t.stock(existente.id)).toBe(50);
    const anterior = await t.prisma.producto.findUniqueOrThrow({ where: { codigo: 'NUEVO-1' } });
    expect(anterior).toMatchObject({ existencia: 100, precioCentavos: 200 });
    expect((await revisar()).resumen).toMatchObject({ sin_cambios: 3, conStock: 0, stockOmitido: 3 });
    await subir('/api/productos/importar', xlsx).expect(400);
    expect(await t.stock(existente.id)).toBe(50);
  });

  it('protege los productos agotados con historial y permite iniciar otros en el mismo archivo', async () => {
    const usuario = await t.prisma.usuario.findFirstOrThrow({ where: { usuario: 'admin' } });
    const compra = await t.prisma.compra.create({ data: { usuarioId: usuario.id, documento: '', observacion: '', totalCentavos: 500 } });
    const p = await t.crearProducto({ codigo: 'AGOTADO', existencia: 0 });
    await t.prisma.detalleCompra.create({ data: { compraId: compra.id, productoId: p.id, cantidad: 1, costoCentavos: 500 } });
    const xlsx = await archivo([
      ['AGOTADO', '', '', '', '', '', 16, '', '', '', '', 50],
      ['SIN-HISTORIAL', 'Otro', 'Tipo', 'Caja', 'Lab', 1, 2, '', '', '', '', 10],
    ]);
    const r = (await subir('/api/productos/importar/revisar', xlsx).expect(200)).body;
    expect(r.resumen).toMatchObject({ conStock: 1, stockOmitido: 1 });
    expect(r.filas[0].avisos[0]).toContain('historial');
    await subir('/api/productos/importar', xlsx).expect(200);
    expect(await t.stock(p.id)).toBe(0);
    expect((await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body.precio).toBe('16.00');
  });

  it('rechaza archivos que no son Excel y pide el permiso de productos', async () => {
    const r = await subir('/api/productos/importar/revisar', Buffer.from('hola,mundo')).expect(400);
    expect(r.body.message).toContain('.xlsx');
    const vendedor = (await t.crearUsuario('vend-imp', ['nueva_venta'])).token;
    await t.http().get('/api/productos/importar/plantilla').set({ Authorization: `Bearer ${vendedor}` }).expect(403);
  });
});

describe('Importar productos desde Excel en una tienda de repuestos', () => {
  let t: AppDePrueba;
  let admin: string;
  beforeAll(async () => {
    t = await crearAppDePrueba({ rubro: 'REPUESTOS' });
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const auth = () => ({ Authorization: `Bearer ${admin}` });
  const descargar = async (url: string) =>
    (await t.http().get(url).set(auth()).buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (p: Buffer) => partes.push(p));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    }).expect(200)).body as Buffer;

  it('la plantilla usa los títulos de Repuestos y la importación guarda toda la ficha del repuesto', async () => {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await descargar('/api/productos/importar/plantilla')) as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Productos')!;
    const titulos: string[] = [];
    hoja.getRow(1).eachCell((c, n) => (titulos[n] = c.text.replace(' *', '')));
    expect(titulos).toContain('Marca');
    for (const titulo of ['Código de tienda', 'Código de producto', 'Código OEM', 'Código de referencia', 'Medidas internas', 'Descripción del artículo'])
      expect(titulos).toContain(titulo);
    expect(titulos).not.toContain('Número de parte');
    expect(titulos).not.toContain('Laboratorio');
    expect(hoja.getRow(2).getCell(2).text).toContain('Filtro de aceite');

    hoja.spliceRows(2, 1);
    const fila = hoja.getRow(2);
    const poner = (titulo: string, v: string | number) => (fila.getCell(titulos.indexOf(titulo)).value = v);
    poner('Código de tienda', '0090');
    poner('Descripción', 'Filtro de aire');
    poner('Código de producto', 'FA-1234');
    poner('Código OEM', '21707134');
    poner('Código de referencia', 'A76060, DSC-6978 ,550247');
    poner('Medidas internas', 'DIAMETRO 127 MM.');
    poner('Descripción del artículo', 'Filtro de aire primario para camión');
    poner('Tipo', 'Filtros');
    poner('Presentación', 'Pieza');
    poner('Marca', 'Bosch');
    poner('Precio venta (Bs)', 95);
    const xlsx = Buffer.from(await libro.xlsx.writeBuffer());
    const subir = (ruta: string) => t.http().post(ruta).set({ ...auth(), 'Content-Type': 'application/octet-stream' }).send(xlsx);

    const r = (await subir('/api/productos/importar/revisar').expect(200)).body;
    expect(r.resumen).toMatchObject({ crear: 1, error: 0 });
    expect(r.catalogosNuevos.laboratorios).toEqual([]);
    await subir('/api/productos/importar').expect(200);
    const p = await t.prisma.producto.findFirstOrThrow({
      where: { codigo: '0090' },
      include: { repuesto: { include: { marca: true, referencias: { orderBy: { codigo: 'asc' } } } }, farmacia: true },
    });
    expect(p.repuesto).toMatchObject({
      parte: 'FA-1234',
      oem: '21707134',
      medidas: 'DIAMETRO 127 MM.',
      articulo: 'Filtro de aire primario para camión',
      marca: { nombre: 'Bosch' },
    });
    // Cada código de referencia por separado; el guion queda dentro del código.
    expect(p.repuesto!.referencias.map((r) => r.codigo)).toEqual(['550247', 'A76060', 'DSC-6978']);
    expect(p.farmacia).toBeNull();

    // El Excel "con productos" trae los mismos datos para editarlos.
    const lleno = new ExcelJS.Workbook();
    await lleno.xlsx.load((await descargar('/api/productos/importar/plantilla?productos=1')) as unknown as ArrayBuffer);
    const h = lleno.getWorksheet('Productos')!;
    const tit: string[] = [];
    h.getRow(1).eachCell((c, n) => (tit[n] = c.text.replace(' *', '')));
    const filaLlena = h.getRow(2);
    expect(filaLlena.getCell(tit.indexOf('Código de referencia')).text).toBe('A76060, DSC-6978, 550247'.split(', ').sort().join(', '));
    expect(filaLlena.getCell(tit.indexOf('Medidas internas')).text).toBe('DIAMETRO 127 MM.');
  });

  it('al actualizar, las columnas extra vacías se mantienen y los cambios se informan', async () => {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await descargar('/api/productos/importar/plantilla?productos=1')) as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Productos')!;
    const tit: string[] = [];
    hoja.getRow(1).eachCell((c, n) => (tit[n] = c.text.replace(' *', '')));
    const fila = hoja.getRow(2);
    fila.getCell(tit.indexOf('Código de referencia')).value = null;
    fila.getCell(tit.indexOf('Medidas internas')).value = 'DIAMETRO 130 MM.';
    const xlsx = Buffer.from(await libro.xlsx.writeBuffer());
    const subir = (ruta: string) => t.http().post(ruta).set({ ...auth(), 'Content-Type': 'application/octet-stream' }).send(xlsx);
    const r = (await subir('/api/productos/importar/revisar').expect(200)).body;
    expect(r.filas[0]).toMatchObject({ accion: 'actualizar', cambios: ['Medidas internas'] });
    await subir('/api/productos/importar').expect(200);
    const rep = await t.prisma.productoRepuesto.findFirstOrThrow({ where: { producto: { codigo: '0090' } }, include: { referencias: true } });
    expect(rep.medidas).toBe('DIAMETRO 130 MM.');
    expect(rep.referencias).toHaveLength(3);
  });
});
