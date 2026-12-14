-- Sonidos del sistema: archivos de audio y el sonido asignado a cada evento.
-- Los sonidos predeterminados los crea el backend al iniciar (SonidosService).

-- CreateTable
CREATE TABLE "sonidos" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "datos" BLOB NOT NULL,
    "predeterminado" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "configuracion_sonidos" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "activos" BOOLEAN NOT NULL DEFAULT true,
    "volumen" INTEGER NOT NULL DEFAULT 70,
    "venta_id" INTEGER,
    "error_id" INTEGER,
    "notificacion_id" INTEGER,
    "advertencia_id" INTEGER,
    CONSTRAINT "configuracion_sonidos_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "sonidos" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "configuracion_sonidos_error_id_fkey" FOREIGN KEY ("error_id") REFERENCES "sonidos" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "configuracion_sonidos_notificacion_id_fkey" FOREIGN KEY ("notificacion_id") REFERENCES "sonidos" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "configuracion_sonidos_advertencia_id_fkey" FOREIGN KEY ("advertencia_id") REFERENCES "sonidos" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
