import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

describe('Movimientos por turno', () => {
  let t: AppDePrueba;
  let admin: string;
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN, false);
  });
  afterAll(() => t.cerrar());

  for (const tipo of ['ingreso', 'gasto']) {
    it(`${tipo}: separa turnos, restringe detalle y exportación y permite QR fuera de caja al administrador`, async () => {
      const ruta = `/api/${tipo}s`;
      const { token } = await t.crearUsuario('turno-' + tipo, ['nueva_venta', tipo + 's']);
      const categoriaId = (await t.http().get('/api/categorias-' + tipo).set(auth(token))).body[0].id;
      const registrar = (sesion: string, descripcion: string) =>
        t.http().post(ruta).set(auth(sesion)).send({ categoriaId, metodo: 'qr', monto: '15', descripcion });
      const previo = (await registrar(token, 'Turno anterior').expect(201)).body;
      const externo = (await registrar(admin, 'Externo').expect(201)).body;
      expect(externo.turnoId).toBeNull();
      expect(externo).not.toHaveProperty('comprobante');
      await t.http().post('/api/caja/turno/cerrar').set(auth(token)).send({ contado: '0' }).expect(200);
      await registrar(token, 'Sin turno').expect(409);
      expect((await t.http().get(ruta).set(auth(token))).body.total).toBe(0);
      await t.http().post('/api/caja/turno/abrir').set(auth(token)).send({ montoInicial: '0' }).expect(201);
      const actual = (await registrar(token, 'Turno vigente').expect(201)).body;
      const lista = (await t.http().get(ruta).set(auth(token)).expect(200)).body;
      expect(lista).toMatchObject({ total: 1, porMetodo: { qr: '15.00', efectivo: '0.00' } });
      expect(lista.datos[0].id).toBe(actual.id);
      await t.http().get(ruta + '/' + previo.id).set(auth(token)).expect(404);
      await t.http().get(ruta + '/' + externo.id).set(auth(token)).expect(404);
      expect((await t.http().get(ruta + '?turnoId=' + previo.turnoId).set(auth(token))).body.total).toBe(0);
      expect((await t.http().get(ruta + '?turnoId=' + previo.turnoId).set(auth(admin))).body.total).toBe(1);
      expect((await t.http().get(ruta + '?turnoId=0').set(auth(admin))).body.total).toBe(1);
      const opciones = await t.http().get('/api/caja/turnos/opciones').set(auth(admin)).expect(200);
      expect(opciones.body.map((o: { id: number }) => o.id)).toContain(actual.turnoId);
      const excel = await t.http().get(ruta + '/exportar?formato=excel').set(auth(token)).buffer(true).parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on('data', (p: Buffer) => partes.push(p));
        res.on('end', () => cb(null, Buffer.concat(partes)));
      }).expect(200);
      const libro = new ExcelJS.Workbook();
      await libro.xlsx.load(excel.body);
      const filas = JSON.stringify(libro.worksheets[0].getSheetValues());
      expect(filas).toContain('Turno vigente');
      expect(filas).not.toContain('Comprobante');
      expect(filas).not.toContain('Turno anterior');
      expect(filas).not.toContain('Externo');
      await t.http().get(ruta + '/exportar?formato=pdf').set(auth(token)).expect(200);
    });
  }
});
