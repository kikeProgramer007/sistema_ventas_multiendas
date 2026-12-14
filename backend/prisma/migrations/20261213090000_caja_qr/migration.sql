-- Control de la cuenta QR en cada caja (referencia): saldo QR al abrir y QR esperado al cerrar.
ALTER TABLE "caja_turno" ADD COLUMN "monto_inicial_qr_centavos" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "caja_turno" ADD COLUMN "esperado_qr_centavos" INTEGER;
