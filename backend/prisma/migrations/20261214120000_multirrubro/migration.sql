-- CreateTable
CREATE TABLE "rubro" (
    "codigo" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "tienda" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "rubro" TEXT NOT NULL,
    "configuracionId" INTEGER NOT NULL,
    "nit" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "unica_tienda" CHECK ("id" = 1),
    CONSTRAINT "tienda_rubro_fkey" FOREIGN KEY ("rubro") REFERENCES "rubro" ("codigo") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tienda_configuracionId_fkey" FOREIGN KEY ("configuracionId") REFERENCES "configuracion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "opcion_tienda" (
    "tiendaId" INTEGER NOT NULL,
    "codigo" TEXT NOT NULL,
    "habilitada" BOOLEAN NOT NULL,

    PRIMARY KEY ("tiendaId", "codigo"),
    CONSTRAINT "opcion_tienda_tiendaId_fkey" FOREIGN KEY ("tiendaId") REFERENCES "tienda" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "producto_repuesto" (
    "productoId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "marca" TEXT NOT NULL,
    "parte" TEXT NOT NULL,
    "oem" TEXT NOT NULL,
    "ubicacion" TEXT NOT NULL,
    "procedencia" TEXT NOT NULL,
    CONSTRAINT "producto_repuesto_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "producto" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "referencia_repuesto" (
    "productoId" INTEGER NOT NULL,
    "codigo" TEXT NOT NULL,

    PRIMARY KEY ("productoId", "codigo"),
    CONSTRAINT "referencia_repuesto_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "producto_repuesto" ("productoId") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "aplicacion_vehicular" (
    "productoId" INTEGER NOT NULL,
    "vehiculo" TEXT NOT NULL,

    PRIMARY KEY ("productoId", "vehiculo"),
    CONSTRAINT "aplicacion_vehicular_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "producto_repuesto" ("productoId") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "cotizacion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tiendaId" INTEGER NOT NULL DEFAULT 1,
    "usuarioId" INTEGER NOT NULL,
    "clienteId" INTEGER NOT NULL,
    "nombreCliente" TEXT NOT NULL,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vence" DATETIME NOT NULL,
    "observaciones" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "totalCentavos" INTEGER NOT NULL,
    "ventaId" INTEGER,
    CONSTRAINT "cotizacion_tiendaId_fkey" FOREIGN KEY ("tiendaId") REFERENCES "tienda" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cotizacion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cotizacion_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "cliente" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cotizacion_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "venta" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "detalle_cotizacion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cotizacionId" INTEGER NOT NULL,
    "productoId" INTEGER,
    "servicioId" INTEGER,
    "descripcion" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "precioCentavos" INTEGER NOT NULL,
    "descuentoCentavos" INTEGER NOT NULL,
    CHECK (("productoId" IS NULL) <> ("servicioId" IS NULL)),
    CONSTRAINT "detalle_cotizacion_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "cotizacion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "detalle_cotizacion_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "producto" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "detalle_cotizacion_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "servicio" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "cambio_cotizacion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cotizacionId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estado" TEXT NOT NULL,
    CONSTRAINT "cambio_cotizacion_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "cotizacion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cambio_cotizacion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "tienda_configuracionId_key" ON "tienda"("configuracionId");

-- CreateIndex
CREATE INDEX "producto_repuesto_oem_idx" ON "producto_repuesto"("oem");

-- CreateIndex
CREATE INDEX "producto_repuesto_parte_idx" ON "producto_repuesto"("parte");

-- CreateIndex
CREATE INDEX "referencia_repuesto_codigo_idx" ON "referencia_repuesto"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "cotizacion_ventaId_key" ON "cotizacion"("ventaId");

-- CreateIndex
CREATE INDEX "cotizacion_estado_vence_idx" ON "cotizacion"("estado", "vence");

-- CreateIndex
CREATE INDEX "detalle_cotizacion_cotizacionId_idx" ON "detalle_cotizacion"("cotizacionId");

-- CreateIndex
CREATE INDEX "cambio_cotizacion_cotizacionId_idx" ON "cambio_cotizacion"("cotizacionId");

INSERT INTO rubro VALUES ('FARMACIA','Farmacia'), ('REPUESTOS','Venta de repuestos');
INSERT INTO tienda (id,rubro,configuracionId)
SELECT 1,'FARMACIA',id FROM configuracion WHERE EXISTS(SELECT 1 FROM usuario) ORDER BY id LIMIT 1;
INSERT INTO opcion_tienda SELECT id,'servicios',1 FROM tienda;
INSERT INTO opcion_tienda SELECT id,'cotizaciones',0 FROM tienda;
INSERT INTO opcion_tienda SELECT id,'vencimientos',1 FROM tienda;
INSERT INTO opcion_tienda SELECT id,'empaques',1 FROM tienda;
