-- Logo de la empresa (pantalla de ingreso, barra superior y ticket) y pie del ticket.

-- AlterTable
ALTER TABLE "configuracion" ADD COLUMN "pie_ticket" TEXT NOT NULL DEFAULT '¡Gracias por su compra!';

-- CreateTable
CREATE TABLE "configuracion_logo" (
    "id" INTEGER NOT NULL PRIMARY KEY DEFAULT 1,
    "tipo" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "datos" BLOB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "actualizado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
