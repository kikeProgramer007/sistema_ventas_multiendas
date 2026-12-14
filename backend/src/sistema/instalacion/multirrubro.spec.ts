import { it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

it('migra una farmacia con operaciones y mantiene las claves y montos', () => {
  const db = new Database(':memory:');
  try {
    const base = join(import.meta.dirname, '../../../prisma/migrations');
    const sql = (d: string) => readFileSync(join(base, d, 'migration.sql'), 'utf8');
    const nueva = '20261214120000_multirrubro';
    for (const d of readdirSync(base)
      .filter((d) => /^\d+_/.test(d) && d < nueva)
      .sort())
      db.exec(sql(d));
    db.exec(`
 INSERT INTO configuracion(nombre,telefono,email,direccion) VALUES ('Central','','','');
 INSERT INTO usuario(nombre,correo,usuario,clave_hash,es_admin) VALUES ('Usuario','','encargado','hash-prueba',1);
 INSERT INTO cliente(nombre) VALUES ('Comprador');
 INSERT INTO laboratorio(nombre) VALUES ('Origen');
 INSERT INTO tipo(nombre) VALUES ('Tipo');
 INSERT INTO presentacion(nombre,nombre_corto) VALUES ('Unidad','u');
 INSERT INTO producto(codigo,descripcion,nombre_generico,precio_centavos,existencia,laboratorio_id,tipo_id,presentacion_id)
 VALUES ('A','Comercial','Genérico',500,7,1,1,1);
 INSERT INTO venta(cliente_id,usuario_id,total_centavos,pago_efectivo_centavos) VALUES (1,1,3500,3500);
 `);
    db.transaction(() => db.exec(sql(nueva)))();
    db.exec(sql('20261214150000_normalizacion'));
    expect(
      db
        .prepare(
          'SELECT existencia,nombre_generico,laboratorio_id,tienda_id FROM producto JOIN producto_farmacia ON producto_id=producto.id',
        )
        .get(),
    ).toEqual({ existencia: 7, nombre_generico: 'Genérico', laboratorio_id: 1, tienda_id: 1 });
    expect(db.prepare('SELECT * FROM usuario_tienda').get()).toEqual({ usuario_id: 1, tienda_id: 1 });
    expect(
      db.prepare('SELECT rubro, nombre FROM tienda JOIN configuracion ON configuracion.id=tienda.configuracionId').get(),
    ).toEqual({ rubro: 'FARMACIA', nombre: 'Central' });
    expect(db.prepare('SELECT total_centavos,clave_hash FROM venta JOIN usuario ON usuario_id=usuario.id').get()).toEqual({
      total_centavos: 3500,
      clave_hash: 'hash-prueba',
    });
    expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally {
    db.close();
  }
});

it('actualiza repuestos sin perder códigos, aplicaciones ni opciones personalizadas', () => {
  const db = new Database(':memory:');
  try {
    const base = join(import.meta.dirname, '../../../prisma/migrations');
    const sql = (d: string) => readFileSync(join(base, d, 'migration.sql'), 'utf8');
    const limite = '20261214150000_normalizacion';
    for (const d of readdirSync(base)
      .filter((d) => /^\d+_/.test(d) && d < limite)
      .sort())
      db.exec(sql(d));
    db.exec(`
   INSERT INTO configuracion(nombre,telefono,email,direccion) VALUES ('Central','','','');
   INSERT INTO tienda(id,rubro,configuracionId) VALUES (1,'REPUESTOS',1);
   INSERT INTO opcion_tienda(tiendaId,codigo,habilitada) VALUES (1,'servicios',1);
   INSERT INTO usuario(nombre,correo,usuario,clave_hash,es_admin) VALUES ('Socio','','socio','hash-prueba',1);
   INSERT INTO laboratorio(nombre) VALUES ('Sin laboratorio');
   INSERT INTO tipo(nombre) VALUES ('Filtros');
   INSERT INTO presentacion(nombre,nombre_corto) VALUES ('Pieza','u');
   INSERT INTO producto(codigo,descripcion,nombre_generico,precio_centavos,existencia,laboratorio_id,tipo_id,presentacion_id)
   VALUES ('F1','Filtro','',1000,5,1,1,1);
   INSERT INTO producto_repuesto(productoId,marca,ubicacion,oem,parte,procedencia) VALUES (1,'Industrial','B2','O-1','F-1','Brasil');
   INSERT INTO referencia_repuesto(productoId,codigo) VALUES (1,'AL-1');
   INSERT INTO aplicacion_vehicular(productoId,vehiculo) VALUES (1,'Volvo FH');
  `);
    db.exec(sql(limite));
    expect(
      db
        .prepare(
          'SELECT m.nombre AS marca,u.nombre AS ubicacion,oem,parte,vehiculo,codigo FROM producto_repuesto r JOIN marca m ON m.id=r.marca_id JOIN ubicacion u ON u.id=r.ubicacion_id JOIN aplicacion_vehicular USING(productoId) JOIN referencia_repuesto USING(productoId)',
        )
        .get(),
    ).toEqual({ marca: 'Industrial', ubicacion: 'B2', oem: 'O-1', parte: 'F-1', vehiculo: 'Volvo FH', codigo: 'AL-1' });
    expect(db.prepare('SELECT habilitada FROM opcion_tienda').get()).toEqual({ habilitada: 1 });
    expect(db.prepare('SELECT * FROM producto_farmacia').all()).toEqual([]);
    expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally {
    db.close();
  }
});
