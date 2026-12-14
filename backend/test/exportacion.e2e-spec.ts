import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

const hoy = () => {
  const f = new Date();
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
};

describe('Filtros y exportación a PDF / Excel', () => {
  let t: AppDePrueba;
  let admin: string;
  let cajero: string;
  let cajeroId: number;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    const c = await t.crearUsuario('cajero-exp', ['nueva_venta']);
    cajero = c.token;
    cajeroId = c.id;
    const p = await t.crearProducto({ existencia: 20, precio: 1000 });
    const vender = (body: object) => t.http().post('/api/ventas').set('Authorization', `Bearer ${cajero}`).send(body).expect(201);
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }] });
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 2 }], pago: { metodo: 'qr' } });
  });
  afterAll(() => t.cerrar());

  const get = (ruta: string, token = admin) => t.http().get(ruta).set('Authorization', `Bearer ${token}`).buffer(true);
  const excel = async (ruta: string) => {
    const res = await get(ruta).parse((r, listo) => {
      const partes: Buffer[] = [];
      r.on('data', (p: Buffer) => partes.push(p));
      r.on('end', () => listo(null, Buffer.concat(partes)));
    }).expect(200);
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(res.body as unknown as ExcelJS.Buffer);
    return { res, hoja: libro.worksheets[0] };
  };

  it('ventas: el listado filtra por forma de pago y vendedor', async () => {
    const qr = (await get(`/api/ventas?metodos=qr&usuarioIds=${cajeroId}`).expect(200)).body;
    expect(qr.total).toBe(1);
    expect(qr.datos[0].metodoPago).toBe('qr');
    expect((await get('/api/ventas?metodos=efectivo&usuarioIds=999').expect(200)).body.total).toBe(0);
    // Varios valores: efectivo O qr, de cualquiera de los vendedores elegidos
    expect((await get(`/api/ventas?metodos=efectivo,qr&usuarioIds=999,${cajeroId}`).expect(200)).body.total).toBe(2);
    await get('/api/ventas?metodos=cheque').expect(400);
  });

  it('ventas: exporta lo filtrado a Excel con datos de la farmacia, filtros, usuario y totales', async () => {
    const { res, hoja } = await excel(`/api/ventas/exportar?formato=excel&metodos=efectivo&desde=${hoy()}&hasta=${hoy()}`);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="ventas_\d{4}-\d{2}-\d{2}_\d{4}\.xlsx"/);
    const textos = hoja.getSheetValues().flat().filter((v) => typeof v === 'string' || typeof v === 'object').map((v) => JSON.stringify(v)).join(' ');
    expect(textos).toContain('HISTORIAL DE VENTAS');
    expect(textos).toContain('Generado por: Administrador');
    expect(textos).toContain('FILTROS DEL REPORTE');
    expect(textos).toContain('"Pago"');
    expect(textos).toContain('"Efectivo"');
    expect(textos).toContain('Registros: ');
    // Lista para imprimir en carta, con la cabecera de la tabla repetida y filtros en cada columna.
    expect(hoja.pageSetup.paperSize).toBe(1);
    expect(hoja.pageSetup.fitToWidth).toBe(1);
    expect(hoja.pageSetup.printTitlesRow).toMatch(/^\d+:\d+$/);
    expect(hoja.autoFilter).toBeTruthy();
  });

  it('ventas: exporta a PDF', async () => {
    const res = await get('/api/ventas/exportar?formato=pdf&estado=validas').expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect((res.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('productos, compras, clientes y usuarios exportan con sus filtros', async () => {
    for (const ruta of [
      '/api/productos/exportar?formato=pdf&stock=con_stock',
      '/api/compras/exportar?formato=excel&estado=validas',
      `/api/clientes/exportar?formato=pdf&compras=con&desde=${hoy()}`,
      '/api/usuarios/exportar?formato=excel&rol=usuario',
    ]) {
      await get(ruta).expect(200);
    }
    const clientes = (await get(`/api/clientes?compras=con&desde=${hoy()}&hasta=${hoy()}`).expect(200)).body;
    expect(clientes.datos.every((c: { ventas: number }) => c.ventas > 0)).toBe(true);
    const usuarios = (await get('/api/usuarios?permisos=nueva_venta,arqueo').expect(200)).body;
    expect(usuarios.datos.map((u: { usuario: string }) => u.usuario)).toEqual(expect.arrayContaining(['admin', 'cajero-exp']));
  });

  it('catálogos: exporta con búsqueda y respeta el permiso de cada uno', async () => {
    await get('/api/catalogos/exportar/tipos?formato=pdf&q=a').expect(200);
    await get('/api/catalogos/exportar/servicios?formato=excel').expect(200);
    await get('/api/catalogos/exportar/otro?formato=pdf').expect(404);
    await get('/api/catalogos/exportar/proveedores?formato=pdf', cajero).expect(403);
    await get('/api/ventas/exportar?formato=pdf', cajero).expect(403);
    await get('/api/ventas/exportar?formato=word').expect(400);
  });
});
