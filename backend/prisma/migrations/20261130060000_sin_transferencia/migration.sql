-- La farmacia solo cobra y paga en efectivo o por QR: "transferencia" deja de existir.
-- Lo registrado como transferencia pasa a QR (ninguno de los dos toca el efectivo del cajón).
UPDATE "gasto" SET "metodo" = 'qr' WHERE "metodo" = 'transferencia';
UPDATE "otro_ingreso" SET "metodo" = 'qr' WHERE "metodo" = 'transferencia';
