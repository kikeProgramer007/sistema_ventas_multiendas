-- Fechas de fabricación y compra por lote (ingreso de stock).
ALTER TABLE "lote" ADD COLUMN "fabricado" DATETIME;
ALTER TABLE "lote" ADD COLUMN "comprado" DATETIME;
