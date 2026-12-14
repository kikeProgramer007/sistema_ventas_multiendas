-- Catálogo de proveedores. Los nombres escritos en compras anteriores pasan al catálogo.

-- CreateTable
CREATE TABLE "proveedor" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "nit" TEXT NOT NULL DEFAULT '',
    "telefono" TEXT NOT NULL DEFAULT '',
    "direccion" TEXT NOT NULL DEFAULT '',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" DATETIME
);

-- Datos: un proveedor por cada nombre usado en compras
INSERT INTO "proveedor" ("nombre")
SELECT DISTINCT TRIM("proveedor") FROM "compra" WHERE TRIM("proveedor") <> '' ORDER BY 1;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_compra" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuario_id" INTEGER NOT NULL,
    "proveedor_id" INTEGER,
    "documento" TEXT NOT NULL DEFAULT '',
    "observacion" TEXT NOT NULL DEFAULT '',
    "total_centavos" INTEGER NOT NULL,
    "anulada" BOOLEAN NOT NULL DEFAULT false,
    "anulada_en" DATETIME,
    "anulada_por_id" INTEGER,
    "motivo_anulacion" TEXT,
    CONSTRAINT "compra_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "compra_proveedor_id_fkey" FOREIGN KEY ("proveedor_id") REFERENCES "proveedor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "compra_anulada_por_id_fkey" FOREIGN KEY ("anulada_por_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_compra" ("anulada", "anulada_en", "anulada_por_id", "documento", "fecha", "id", "motivo_anulacion", "observacion", "total_centavos", "usuario_id", "proveedor_id")
SELECT c."anulada", c."anulada_en", c."anulada_por_id", c."documento", c."fecha", c."id", c."motivo_anulacion", c."observacion", c."total_centavos", c."usuario_id",
       (SELECT p."id" FROM "proveedor" p WHERE p."nombre" = TRIM(c."proveedor") ORDER BY p."id" LIMIT 1)
FROM "compra" c;
DROP TABLE "compra";
ALTER TABLE "new_compra" RENAME TO "compra";
CREATE INDEX "compra_fecha_idx" ON "compra"("fecha");
CREATE INDEX "compra_proveedor_id_idx" ON "compra"("proveedor_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "proveedor_nombre_idx" ON "proveedor"("nombre");
