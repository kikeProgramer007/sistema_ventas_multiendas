-- Notificaciones: avisos del sistema y recordatorios, con su estado de lectura por usuario.

-- CreateTable
CREATE TABLE "notificacion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "categoria" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL DEFAULT '',
    "enlace" TEXT,
    "permiso" TEXT,
    "para_usuario_id" INTEGER,
    "creado_por_id" INTEGER,
    "sistema" BOOLEAN NOT NULL DEFAULT false,
    "fecha_aviso" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "emitida" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notificacion_para_usuario_id_fkey" FOREIGN KEY ("para_usuario_id") REFERENCES "usuario" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "notificacion_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "notificacion_lectura" (
    "notificacion_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "leida_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("notificacion_id", "usuario_id"),
    CONSTRAINT "notificacion_lectura_notificacion_id_fkey" FOREIGN KEY ("notificacion_id") REFERENCES "notificacion" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "notificacion_lectura_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "notificacion_fecha_aviso_idx" ON "notificacion"("fecha_aviso");
