-- Otros ingresos (dinero que entra sin ser una venta) y su catálogo de categorías.
-- Los ingresos en efectivo entran a la caja abierta (suman al efectivo esperado al cerrar).

-- CreateTable
CREATE TABLE "categoria_ingreso" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" DATETIME
);

-- CreateTable
CREATE TABLE "otro_ingreso" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "categoria_id" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,
    "monto_centavos" INTEGER NOT NULL,
    "metodo" TEXT NOT NULL,
    "comprobante" TEXT NOT NULL DEFAULT '',
    "usuario_id" INTEGER NOT NULL,
    "turno_id" INTEGER,
    "anulado" BOOLEAN NOT NULL DEFAULT false,
    "anulado_en" DATETIME,
    "anulado_por_id" INTEGER,
    "motivo_anulacion" TEXT,
    CONSTRAINT "otro_ingreso_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "categoria_ingreso" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "otro_ingreso_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "otro_ingreso_anulado_por_id_fkey" FOREIGN KEY ("anulado_por_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "otro_ingreso_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "caja_turno" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "otro_ingreso_fecha_idx" ON "otro_ingreso"("fecha");
CREATE INDEX "otro_ingreso_turno_id_idx" ON "otro_ingreso"("turno_id");
CREATE INDEX "otro_ingreso_categoria_id_idx" ON "otro_ingreso"("categoria_id");

-- Categorías iniciales (se pueden cambiar en Configuración > Catálogos > Categorías de ingreso)
INSERT INTO "categoria_ingreso" ("nombre") VALUES
    ('Reposición de cambio'),
    ('Aporte del propietario'),
    ('Cobro de deuda de cliente'),
    ('Devolución de proveedor'),
    ('Otros');

-- Permiso nuevo
INSERT OR IGNORE INTO "permiso" ("clave", "nombre") VALUES ('ingresos', 'Otros ingresos');
