import { createRequire } from 'node:module';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { crearAppDePrueba, CLAVE_ADMIN } from './utils/app-de-prueba.js';

// Usar el mismo cliente de Socket.IO que la interfaz, sin añadirlo al servidor.
const { io } = createRequire(new URL('../../frontend/package.json', import.meta.url))('socket.io-client');

it('el administrador recibe aperturas, ventas, cierres y compras de otra sesión', async () => {
  const t = await crearAppDePrueba();
  try {
    const admin = await t.login('admin', CLAVE_ADMIN);
    const caja = await t.crearUsuario('caja-red', ['nueva_venta', 'compras']);
    const p = await t.crearProducto({ existencia: 10 });
    await t.app.listen(0, '127.0.0.1');
    const socket = io(await t.app.getUrl(), { transports: ['websocket'], auth: { token: admin }, reconnection: false });
    try {
      const esperar = (evento: string) => once(socket, evento, { signal: AbortSignal.timeout(5000) });
      await esperar('connect');
      const post = (ruta: string, datos: object) =>
        t.http().post('/api/' + ruta).set('Authorization', 'Bearer ' + caja.token).send(datos);
      const get = (ruta: string) => t.http().get('/api/' + ruta).set('Authorization', 'Bearer ' + admin).expect(200);
      const hoy = new Date().toLocaleDateString('en-CA');
      await Promise.all([esperar('turnos:actualizados'), post('caja/turno/cerrar', { contado: '0' }).expect(200)]);
      await Promise.all([esperar('turnos:actualizados'), post('caja/turno/abrir', { montoInicial: '50' }).expect(201)]);
      await Promise.all([esperar('venta:registrada'), post('ventas', { items: [{ tipo: 'producto', productoId: p.id, cantidad: 1 }] }).expect(201)]);
      const dia = await get('tablero/ventas?alcance=periodo&desde=' + hoy + '&hasta=' + hoy);
      expect(dia.body.resumen.total).toBe('10.00');
      expect((await get('tablero/ventas?alcance=caja')).body.resumen.total).toBe('0.00');
      expect((await get('caja/arqueo?fecha=' + hoy)).body.total).toBe('10.00');
      const [[evento]] = await Promise.all([esperar('productos:actualizados'), post('compras', { items: [{ productoId: p.id, cantidad: 2, costo: '3' }] }).expect(201)]);
      expect(evento.motivo).toBe('compra');
    } finally {
      socket.disconnect();
    }
  } finally {
    await t.cerrar();
  }
});
