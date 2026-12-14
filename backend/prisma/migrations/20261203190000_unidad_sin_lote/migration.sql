-- El producto se vende por unidad. El precio de compra vive en el producto.
-- Si también se vende por tira, unidades_por_tira y precio_tira_centavos lo indican.
-- El stock queda en producto.existencia (ya no se opera por lote).

ALTER TABLE "producto" ADD COLUMN "precio_compra_centavos" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "producto" ADD COLUMN "unidades_por_tira" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "producto" ADD COLUMN "precio_tira_centavos" INTEGER;

-- Antes el precio era del envase y el suelto era opcional. Ahora el precio es de la unidad
-- y el envase pasa a ser la tira.
UPDATE "producto"
SET "precio_tira_centavos" = "precio_centavos",
    "unidades_por_tira" = "unidades_por_envase",
    "precio_centavos" = "precio_unidad_centavos"
WHERE "unidades_por_envase" > 1 AND "precio_unidad_centavos" IS NOT NULL;

UPDATE "producto"
SET "precio_tira_centavos" = "precio_centavos",
    "unidades_por_tira" = "unidades_por_envase",
    "precio_centavos" = MAX(1, ("precio_centavos" + "unidades_por_envase" / 2) / "unidades_por_envase")
WHERE "unidades_por_envase" > 1 AND "precio_unidad_centavos" IS NULL;

UPDATE "producto"
SET "precio_compra_centavos" = COALESCE((
  SELECT "costo_centavos" FROM "lote"
  WHERE "lote"."producto_id" = "producto"."id" AND "lote"."activo" = 1
  ORDER BY "lote"."id" DESC LIMIT 1
), 0);

CREATE TABLE "detalle_compra" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "compra_id" INTEGER NOT NULL,
    "producto_id" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "costo_centavos" INTEGER NOT NULL,
    CONSTRAINT "detalle_compra_compra_id_fkey" FOREIGN KEY ("compra_id") REFERENCES "compra" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "detalle_compra_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "producto" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "detalle_compra_compra_id_idx" ON "detalle_compra"("compra_id");
CREATE INDEX "detalle_compra_producto_id_idx" ON "detalle_compra"("producto_id");

INSERT INTO "detalle_compra" ("compra_id", "producto_id", "cantidad", "costo_centavos")
SELECT "compra_id", "producto_id", "cantidad_inicial", "costo_centavos"
FROM "lote" WHERE "compra_id" IS NOT NULL;

ALTER TABLE "detalle_venta" ADD COLUMN "por_tira" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ajuste_inventario" ADD COLUMN "producto_id" INTEGER REFERENCES "producto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
UPDATE "ajuste_inventario"
SET "producto_id" = (SELECT "producto_id" FROM "lote" WHERE "lote"."id" = "ajuste_inventario"."lote_id")
WHERE "lote_id" IS NOT NULL;

CREATE TABLE "ajuste_inventario_nueva" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lote_id" INTEGER,
    "producto_id" INTEGER,
    "usuario_id" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    CONSTRAINT "ajuste_inventario_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "lote" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ajuste_inventario_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "producto" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ajuste_inventario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "ajuste_inventario_nueva" ("id", "fecha", "lote_id", "producto_id", "usuario_id", "cantidad", "motivo")
SELECT "id", "fecha", "lote_id", "producto_id", "usuario_id", "cantidad", "motivo" FROM "ajuste_inventario";
DROP TABLE "ajuste_inventario";
ALTER TABLE "ajuste_inventario_nueva" RENAME TO "ajuste_inventario";
CREATE INDEX "ajuste_inventario_lote_id_idx" ON "ajuste_inventario"("lote_id");
CREATE INDEX "ajuste_inventario_producto_id_idx" ON "ajuste_inventario"("producto_id");
CREATE INDEX "ajuste_inventario_fecha_idx" ON "ajuste_inventario"("fecha");

ALTER TABLE "producto" DROP COLUMN "unidades_por_envase";
ALTER TABLE "producto" DROP COLUMN "precio_unidad_centavos";
