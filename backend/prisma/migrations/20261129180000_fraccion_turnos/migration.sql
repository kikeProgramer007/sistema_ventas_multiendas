-- Venta fraccionada (unidades por envase) y turnos de caja (apertura y cierre).
-- Los productos existentes quedan con 1 unidad por envase: nada cambia para ellos.

-- CreateTable
CREATE TABLE "caja_turno" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "usuario_id" INTEGER NOT NULL,
    "abierta_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "monto_inicial_centavos" INTEGER NOT NULL,
    "cerrada_en" DATETIME,
    "esperado_centavos" INTEGER,
    "contado_centavos" INTEGER,
    "diferencia_centavos" INTEGER,
    "observacion" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "caja_turno_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- AlterTable
ALTER TABLE "producto" ADD COLUMN "unidades_por_envase" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "producto" ADD COLUMN "precio_unidad_centavos" INTEGER;

-- AlterTable
ALTER TABLE "detalle_venta" ADD COLUMN "fraccion" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "detalle_venta" ADD COLUMN "unidades" INTEGER NOT NULL DEFAULT 0;

-- Datos: en el detalle anterior cada cantidad era una unidad del lote
UPDATE "detalle_venta" SET "unidades" = "cantidad" WHERE "producto_id" IS NOT NULL;

-- AlterTable
ALTER TABLE "venta" ADD COLUMN "turno_id" INTEGER REFERENCES "caja_turno" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "caja_turno_usuario_id_cerrada_en_idx" ON "caja_turno"("usuario_id", "cerrada_en");

-- CreateIndex
CREATE INDEX "caja_turno_abierta_en_idx" ON "caja_turno"("abierta_en");

-- CreateIndex
CREATE INDEX "venta_turno_id_idx" ON "venta"("turno_id");
