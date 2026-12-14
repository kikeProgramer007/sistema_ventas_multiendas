-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_venta" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cliente_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "total_centavos" INTEGER NOT NULL,
    "importe_recibido_centavos" INTEGER,
    "cambio_centavos" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" DATETIME,
    "anulada" BOOLEAN NOT NULL DEFAULT false,
    "anulada_en" DATETIME,
    "anulada_por_id" INTEGER,
    "motivo_anulacion" TEXT,
    CONSTRAINT "venta_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "venta_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "venta_anulada_por_id_fkey" FOREIGN KEY ("anulada_por_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_venta" ("activo", "cambio_centavos", "cliente_id", "eliminado_en", "fecha", "id", "importe_recibido_centavos", "total_centavos", "usuario_id") SELECT "activo", "cambio_centavos", "cliente_id", "eliminado_en", "fecha", "id", "importe_recibido_centavos", "total_centavos", "usuario_id" FROM "venta";
DROP TABLE "venta";
ALTER TABLE "new_venta" RENAME TO "venta";
CREATE INDEX "venta_fecha_idx" ON "venta"("fecha");
CREATE INDEX "venta_anulada_fecha_idx" ON "venta"("anulada", "fecha");
CREATE INDEX "venta_usuario_id_fecha_idx" ON "venta"("usuario_id", "fecha");
CREATE INDEX "venta_cliente_id_idx" ON "venta"("cliente_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
