-- Lotes, compras, ajustes de inventario, servicios y forma de pago.
-- Los datos existentes se conservan:
--   * cada producto con stock pasa a tener un lote con su vencimiento y existencia (costo 0, desconocido)
--   * las ventas anteriores quedan registradas como pagadas en efectivo
--   * el detalle de ventas anteriores guarda el nombre del producto

-- CreateTable
CREATE TABLE "compra" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuario_id" INTEGER NOT NULL,
    "proveedor" TEXT NOT NULL DEFAULT '',
    "documento" TEXT NOT NULL DEFAULT '',
    "observacion" TEXT NOT NULL DEFAULT '',
    "total_centavos" INTEGER NOT NULL,
    "anulada" BOOLEAN NOT NULL DEFAULT false,
    "anulada_en" DATETIME,
    "anulada_por_id" INTEGER,
    "motivo_anulacion" TEXT,
    CONSTRAINT "compra_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "compra_anulada_por_id_fkey" FOREIGN KEY ("anulada_por_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "lote" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "producto_id" INTEGER NOT NULL,
    "compra_id" INTEGER,
    "numero" TEXT NOT NULL DEFAULT '',
    "vencimiento" DATETIME,
    "cantidad_inicial" INTEGER NOT NULL,
    "existencia" INTEGER NOT NULL,
    "costo_centavos" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lote_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "producto" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "lote_compra_id_fkey" FOREIGN KEY ("compra_id") REFERENCES "compra" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ajuste_inventario" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lote_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    CONSTRAINT "ajuste_inventario_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "lote" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ajuste_inventario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "servicio" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "precio_centavos" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" DATETIME
);

-- AlterTable
ALTER TABLE "configuracion" ADD COLUMN "dias_por_vencer" INTEGER NOT NULL DEFAULT 60;

-- AlterTable
ALTER TABLE "venta" ADD COLUMN "pago_efectivo_centavos" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "venta" ADD COLUMN "pago_qr_centavos" INTEGER NOT NULL DEFAULT 0;

-- Datos: ventas anteriores pagadas en efectivo
UPDATE "venta" SET "pago_efectivo_centavos" = "total_centavos";

-- Datos: el stock actual de cada producto pasa a un lote inicial
INSERT INTO "lote" ("producto_id", "numero", "vencimiento", "cantidad_inicial", "existencia", "costo_centavos", "activo", "creado_en")
SELECT "id", '', "vencimiento", "existencia", "existencia", 0, true, strftime('%Y-%m-%dT%H:%M:%S.000+00:00', 'now') FROM "producto" WHERE "existencia" > 0;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_producto" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "precio_centavos" INTEGER NOT NULL,
    "existencia" INTEGER NOT NULL DEFAULT 0,
    "stock_minimo" INTEGER NOT NULL DEFAULT 10,
    "laboratorio_id" INTEGER NOT NULL,
    "presentacion_id" INTEGER NOT NULL,
    "tipo_id" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" DATETIME,
    CONSTRAINT "producto_laboratorio_id_fkey" FOREIGN KEY ("laboratorio_id") REFERENCES "laboratorio" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "producto_presentacion_id_fkey" FOREIGN KEY ("presentacion_id") REFERENCES "presentacion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "producto_tipo_id_fkey" FOREIGN KEY ("tipo_id") REFERENCES "tipo" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_producto" ("activo", "codigo", "descripcion", "eliminado_en", "existencia", "id", "laboratorio_id", "precio_centavos", "presentacion_id", "tipo_id") SELECT "activo", "codigo", "descripcion", "eliminado_en", "existencia", "id", "laboratorio_id", "precio_centavos", "presentacion_id", "tipo_id" FROM "producto";
DROP TABLE "producto";
ALTER TABLE "new_producto" RENAME TO "producto";
CREATE UNIQUE INDEX "producto_codigo_key" ON "producto"("codigo");
CREATE INDEX "producto_descripcion_idx" ON "producto"("descripcion");
CREATE TABLE "new_detalle_venta" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "venta_id" INTEGER NOT NULL,
    "producto_id" INTEGER,
    "lote_id" INTEGER,
    "servicio_id" INTEGER,
    "descripcion" TEXT NOT NULL DEFAULT '',
    "cantidad" INTEGER NOT NULL,
    "precio_centavos" INTEGER NOT NULL,
    "descuento_centavos" INTEGER NOT NULL DEFAULT 0,
    "total_centavos" INTEGER NOT NULL,
    "costo_centavos" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "detalle_venta_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "venta" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "detalle_venta_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "producto" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "detalle_venta_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "lote" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "detalle_venta_servicio_id_fkey" FOREIGN KEY ("servicio_id") REFERENCES "servicio" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_detalle_venta" ("cantidad", "descuento_centavos", "id", "precio_centavos", "producto_id", "total_centavos", "venta_id", "descripcion")
SELECT d."cantidad", d."descuento_centavos", d."id", d."precio_centavos", d."producto_id", d."total_centavos", d."venta_id", COALESCE(p."descripcion", '')
FROM "detalle_venta" d LEFT JOIN "producto" p ON p."id" = d."producto_id";
DROP TABLE "detalle_venta";
ALTER TABLE "new_detalle_venta" RENAME TO "detalle_venta";
CREATE INDEX "detalle_venta_venta_id_idx" ON "detalle_venta"("venta_id");
CREATE INDEX "detalle_venta_producto_id_idx" ON "detalle_venta"("producto_id");
CREATE INDEX "detalle_venta_lote_id_idx" ON "detalle_venta"("lote_id");
CREATE INDEX "detalle_venta_servicio_id_idx" ON "detalle_venta"("servicio_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "lote_producto_id_vencimiento_idx" ON "lote"("producto_id", "vencimiento");

-- CreateIndex
CREATE INDEX "lote_vencimiento_idx" ON "lote"("vencimiento");

-- CreateIndex
CREATE INDEX "lote_compra_id_idx" ON "lote"("compra_id");

-- CreateIndex
CREATE INDEX "compra_fecha_idx" ON "compra"("fecha");

-- CreateIndex
CREATE INDEX "ajuste_inventario_lote_id_idx" ON "ajuste_inventario"("lote_id");

-- CreateIndex
CREATE INDEX "ajuste_inventario_fecha_idx" ON "ajuste_inventario"("fecha");
