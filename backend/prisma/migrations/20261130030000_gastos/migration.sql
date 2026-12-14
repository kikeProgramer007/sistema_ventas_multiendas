-- Gastos de la farmacia y su catálogo de categorías.
-- Los gastos en efectivo salen de la caja abierta (restan del efectivo esperado al cerrar).

-- CreateTable
CREATE TABLE "categoria_gasto" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" DATETIME
);

-- CreateTable
CREATE TABLE "gasto" (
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
    CONSTRAINT "gasto_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "categoria_gasto" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "gasto_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "gasto_anulado_por_id_fkey" FOREIGN KEY ("anulado_por_id") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "gasto_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "caja_turno" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "gasto_fecha_idx" ON "gasto"("fecha");
CREATE INDEX "gasto_turno_id_idx" ON "gasto"("turno_id");
CREATE INDEX "gasto_categoria_id_idx" ON "gasto"("categoria_id");

-- Categorías iniciales (se pueden cambiar en Configuración > Catálogos > Categorías de gasto)
INSERT INTO "categoria_gasto" ("nombre") VALUES
    ('Servicios básicos (luz, agua, internet)'),
    ('Alquiler'),
    ('Sueldos y honorarios'),
    ('Limpieza y mantenimiento'),
    ('Transporte y envíos'),
    ('Material de oficina y bolsas'),
    ('Impuestos y trámites'),
    ('Otros');

-- Permiso nuevo
INSERT OR IGNORE INTO "permiso" ("clave", "nombre") VALUES ('gastos', 'Gastos');
