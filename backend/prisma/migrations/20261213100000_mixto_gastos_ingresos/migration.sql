-- Gastos y otros ingresos en efectivo, QR o mixto: se guarda la parte QR (el efectivo es monto − parte QR).
ALTER TABLE "gasto" ADD COLUMN "monto_qr_centavos" INTEGER NOT NULL DEFAULT 0;
UPDATE "gasto" SET "monto_qr_centavos" = "monto_centavos" WHERE "metodo" = 'qr';
ALTER TABLE "otro_ingreso" ADD COLUMN "monto_qr_centavos" INTEGER NOT NULL DEFAULT 0;
UPDATE "otro_ingreso" SET "monto_qr_centavos" = "monto_centavos" WHERE "metodo" = 'qr';
