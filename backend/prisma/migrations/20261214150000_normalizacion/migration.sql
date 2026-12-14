PRAGMA foreign_keys=OFF;
BEGIN IMMEDIATE;
-- CreateTable
CREATE TABLE "producto_farmacia" (
    "producto_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre_generico" TEXT NOT NULL DEFAULT '',
    "laboratorio_id" INTEGER NOT NULL,
    CONSTRAINT "producto_farmacia_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "producto" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "producto_farmacia_laboratorio_id_fkey" FOREIGN KEY ("laboratorio_id") REFERENCES "laboratorio" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "opcion_sistema" (
    "codigo" TEXT NOT NULL PRIMARY KEY,
    "clase" TEXT NOT NULL,
    "nombre" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "usuario_tienda" (
    "usuario_id" INTEGER NOT NULL,
    "tienda_id" INTEGER NOT NULL,

    PRIMARY KEY ("usuario_id", "tienda_id"),
    CONSTRAINT "usuario_tienda_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "usuario_tienda_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tienda" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tienda_id" INTEGER NOT NULL DEFAULT 1,
    "usuario_id" INTEGER NOT NULL,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accion" TEXT NOT NULL,
    "detalle" TEXT NOT NULL,
    CONSTRAINT "auditoria_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tienda" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO opcion_sistema(codigo,clase,nombre) VALUES
 ('servicios','MODULO','Servicios'),('cotizaciones','MODULO','Cotizaciones'),
 ('empaques','FUNCIONALIDAD','Venta por empaque'),('vencimientos','FUNCIONALIDAD','Vencimientos en compras');
INSERT OR IGNORE INTO opcion_sistema SELECT DISTINCT codigo,'FUNCIONALIDAD',codigo FROM opcion_tienda;
INSERT INTO usuario_tienda SELECT usuario.id,tienda.id FROM usuario CROSS JOIN tienda;
INSERT INTO producto_farmacia(producto_id,laboratorio_id,nombre_generico)
 SELECT id,laboratorio_id,nombre_generico FROM producto WHERE EXISTS(SELECT 1 FROM tienda WHERE rubro='FARMACIA');
-- Mantener referencias de importaciones antiguas del perfil de repuestos.
INSERT OR IGNORE INTO producto_repuesto(productoId,marca,parte,oem,ubicacion,procedencia)
 SELECT p.id,CASE WHEN l.nombre='Sin laboratorio' THEN '' ELSE l.nombre END,p.nombre_generico,'','',''
 FROM producto p JOIN laboratorio l ON l.id=p.laboratorio_id WHERE EXISTS(SELECT 1 FROM tienda WHERE rubro='REPUESTOS');



CREATE TABLE "new_producto" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "precio_centavos" INTEGER NOT NULL,
    "precio_compra_centavos" INTEGER NOT NULL DEFAULT 0,
    "existencia" INTEGER NOT NULL DEFAULT 0,
    "stock_minimo" INTEGER NOT NULL DEFAULT 10,
    "unidades_por_tira" INTEGER NOT NULL DEFAULT 0,
    "precio_tira_centavos" INTEGER,
    "empaque" TEXT NOT NULL DEFAULT 'TIRA',
    "presentacion_id" INTEGER NOT NULL,
    "tipo_id" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" DATETIME,
    "imagen_version" INTEGER,
    "proximo_vencimiento" DATETIME,
    CONSTRAINT "producto_presentacion_id_fkey" FOREIGN KEY ("presentacion_id") REFERENCES "presentacion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "producto_tipo_id_fkey" FOREIGN KEY ("tipo_id") REFERENCES "tipo" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_producto" ("activo", "codigo", "descripcion", "eliminado_en", "empaque", "existencia", "id", "imagen_version", "precio_centavos", "precio_compra_centavos", "precio_tira_centavos", "presentacion_id", "proximo_vencimiento", "stock_minimo", "tipo_id", "unidades_por_tira") SELECT "activo", "codigo", "descripcion", "eliminado_en", "empaque", "existencia", "id", "imagen_version", "precio_centavos", "precio_compra_centavos", "precio_tira_centavos", "presentacion_id", "proximo_vencimiento", "stock_minimo", "tipo_id", "unidades_por_tira" FROM "producto";
DROP TABLE "producto";
ALTER TABLE "new_producto" RENAME TO "producto";
CREATE UNIQUE INDEX "producto_codigo_key" ON "producto"("codigo");
CREATE INDEX "producto_descripcion_idx" ON "producto"("descripcion");
CREATE INDEX "producto_proximo_vencimiento_idx" ON "producto"("proximo_vencimiento");
CREATE TABLE "new_opcion_tienda" (
    "tiendaId" INTEGER NOT NULL,
    "codigo" TEXT NOT NULL,
    "habilitada" BOOLEAN NOT NULL,

    PRIMARY KEY ("tiendaId", "codigo"),
    CONSTRAINT "opcion_tienda_codigo_fkey" FOREIGN KEY ("codigo") REFERENCES "opcion_sistema" ("codigo") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "opcion_tienda_tiendaId_fkey" FOREIGN KEY ("tiendaId") REFERENCES "tienda" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_opcion_tienda" ("codigo", "habilitada", "tiendaId") SELECT "codigo", "habilitada", "tiendaId" FROM "opcion_tienda";
DROP TABLE "opcion_tienda";
ALTER TABLE "new_opcion_tienda" RENAME TO "opcion_tienda";



-- CreateIndex
CREATE INDEX "producto_farmacia_nombre_generico_idx" ON "producto_farmacia"("nombre_generico");

-- CreateIndex
CREATE INDEX "producto_farmacia_laboratorio_id_idx" ON "producto_farmacia"("laboratorio_id");

-- CreateIndex
CREATE INDEX "auditoria_tienda_id_fecha_idx" ON "auditoria"("tienda_id", "fecha");
ALTER TABLE "producto" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cliente" ADD COLUMN tienda_id INTEGER DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "servicio" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "proveedor" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "venta" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "compra" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "caja_turno" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gasto" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "otro_ingreso" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ajuste_inventario" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tipo" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "presentacion" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "laboratorio" ADD COLUMN tienda_id INTEGER NOT NULL DEFAULT 1 REFERENCES tienda(id) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Una instalación sin registrar puede contener el cliente técnico de la versión anterior.
UPDATE cliente SET tienda_id=NULL WHERE NOT EXISTS (SELECT 1 FROM tienda);
CREATE TRIGGER usuario_tienda_alta AFTER INSERT ON usuario
BEGIN
 INSERT INTO usuario_tienda(usuario_id,tienda_id) SELECT NEW.id,id FROM tienda;
END;
CREATE TRIGGER tienda_usuarios_alta AFTER INSERT ON tienda
BEGIN
 UPDATE cliente SET tienda_id=NEW.id WHERE tienda_id IS NULL;
 INSERT OR IGNORE INTO usuario_tienda(usuario_id,tienda_id) SELECT id,NEW.id FROM usuario;
END;
CREATE TABLE marca(id INTEGER PRIMARY KEY AUTOINCREMENT,nombre TEXT NOT NULL UNIQUE);
CREATE TABLE ubicacion(id INTEGER PRIMARY KEY AUTOINCREMENT,nombre TEXT NOT NULL UNIQUE);
INSERT INTO marca(nombre) SELECT DISTINCT marca FROM producto_repuesto WHERE marca<>'';
INSERT INTO ubicacion(nombre) SELECT DISTINCT ubicacion FROM producto_repuesto WHERE ubicacion<>'';
CREATE TABLE ficha_repuesto(
 productoId INTEGER PRIMARY KEY REFERENCES producto(id) ON DELETE CASCADE ON UPDATE CASCADE,
 marca_id INTEGER REFERENCES marca(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 ubicacion_id INTEGER REFERENCES ubicacion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 parte TEXT NOT NULL,oem TEXT NOT NULL,procedencia TEXT NOT NULL
);
INSERT INTO ficha_repuesto SELECT p.productoId,m.id,u.id,p.parte,p.oem,p.procedencia
 FROM producto_repuesto p LEFT JOIN marca m ON m.nombre=p.marca LEFT JOIN ubicacion u ON u.nombre=p.ubicacion;
DROP TABLE producto_repuesto;
ALTER TABLE ficha_repuesto RENAME TO producto_repuesto;
CREATE INDEX producto_repuesto_oem_idx ON producto_repuesto(oem);
CREATE INDEX producto_repuesto_parte_idx ON producto_repuesto(parte);
CREATE TABLE marca_vehiculo(id INTEGER PRIMARY KEY AUTOINCREMENT,nombre TEXT NOT NULL UNIQUE);
CREATE TABLE modelo_vehiculo(id INTEGER PRIMARY KEY AUTOINCREMENT,nombre TEXT NOT NULL,
 marca_id INTEGER NOT NULL REFERENCES marca_vehiculo(id) ON DELETE RESTRICT ON UPDATE CASCADE,UNIQUE(marca_id,nombre));
CREATE TABLE version_vehiculo(etiqueta TEXT PRIMARY KEY NOT NULL,modelo_id INTEGER REFERENCES modelo_vehiculo(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 motor TEXT,desde INTEGER,hasta INTEGER,CHECK(desde IS NULL OR hasta IS NULL OR desde<=hasta));
INSERT INTO version_vehiculo(etiqueta) SELECT DISTINCT vehiculo FROM aplicacion_vehicular;
CREATE TABLE aplicaciones(
 productoId INTEGER NOT NULL REFERENCES producto_repuesto(productoId) ON DELETE CASCADE ON UPDATE CASCADE,
 vehiculo TEXT NOT NULL REFERENCES version_vehiculo(etiqueta) ON DELETE RESTRICT ON UPDATE CASCADE,
 PRIMARY KEY(productoId,vehiculo));
INSERT INTO aplicaciones SELECT productoId,vehiculo FROM aplicacion_vehicular;
DROP TABLE aplicacion_vehicular;
ALTER TABLE aplicaciones RENAME TO aplicacion_vehicular;
CREATE TEMP TABLE validar_integridad (errores INTEGER CHECK(errores=0));
INSERT INTO validar_integridad SELECT count(*) FROM pragma_foreign_key_check;
DROP TABLE validar_integridad;
COMMIT;
PRAGMA foreign_keys=ON;
