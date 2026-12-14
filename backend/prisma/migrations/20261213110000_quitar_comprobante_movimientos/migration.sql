-- Conservar los movimientos completos salvo el número de comprobante.
BEGIN TRANSACTION;
ALTER TABLE "gasto" DROP COLUMN "comprobante";
ALTER TABLE "otro_ingreso" DROP COLUMN "comprobante";
COMMIT;
