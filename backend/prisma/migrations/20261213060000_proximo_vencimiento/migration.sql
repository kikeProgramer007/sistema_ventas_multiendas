-- Vencimiento más próximo de cada producto (entre sus lotes activos con stock), para verlo y ordenar en el listado.
ALTER TABLE "producto" ADD COLUMN "proximo_vencimiento" DATETIME;
UPDATE "producto" SET "proximo_vencimiento" = (
  SELECT MIN("lote"."vencimiento") FROM "lote"
  WHERE "lote"."producto_id" = "producto"."id" AND "lote"."activo" = 1 AND "lote"."existencia" > 0 AND "lote"."vencimiento" IS NOT NULL
);
CREATE INDEX "producto_proximo_vencimiento_idx" ON "producto"("proximo_vencimiento");
