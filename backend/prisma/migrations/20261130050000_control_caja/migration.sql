-- Control de cajas abiertas por mucho tiempo:
-- qué hacer si la caja quedó abierta de un día anterior (solo avisar / no dejar vender)
-- y a las cuántas horas avisar al administrador.

-- AlterTable
ALTER TABLE "configuracion" ADD COLUMN "caja_dia_anterior" TEXT NOT NULL DEFAULT 'avisar';
ALTER TABLE "configuracion" ADD COLUMN "horas_aviso_caja" INTEGER NOT NULL DEFAULT 12;

-- AlterTable: cuándo se avisó por última vez que esta caja sigue abierta
ALTER TABLE "caja_turno" ADD COLUMN "aviso_abierta_en" DATETIME;
