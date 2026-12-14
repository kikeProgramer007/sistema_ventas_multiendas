-- Compras pagadas en efectivo que salen de la caja (opción de Configuración > Control de caja, apagada por defecto).
ALTER TABLE "configuracion" ADD COLUMN "compras_descuentan_caja" BOOLEAN NOT NULL DEFAULT false;

-- Forma de pago de la compra: efectivo | qr | mixto. Las compras anteriores quedan como efectivo (sin caja).
ALTER TABLE "compra" ADD COLUMN "metodo_pago" TEXT NOT NULL DEFAULT 'efectivo';
ALTER TABLE "compra" ADD COLUMN "pago_efectivo_centavos" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "compra" ADD COLUMN "pago_qr_centavos" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "compra" ADD COLUMN "turno_id" INTEGER REFERENCES "caja_turno" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
UPDATE "compra" SET "pago_efectivo_centavos" = "total_centavos";
CREATE INDEX "compra_turno_id_idx" ON "compra"("turno_id");
