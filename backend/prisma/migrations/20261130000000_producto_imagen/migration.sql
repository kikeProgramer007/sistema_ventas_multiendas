-- Foto de cada producto (tabla aparte) y su versión en el producto.

-- AlterTable
ALTER TABLE "producto" ADD COLUMN "imagen_version" INTEGER;

-- CreateTable
CREATE TABLE "producto_imagen" (
    "producto_id" INTEGER NOT NULL PRIMARY KEY,
    "tipo" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "datos" BLOB NOT NULL,
    "actualizado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "producto_imagen_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "producto" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
