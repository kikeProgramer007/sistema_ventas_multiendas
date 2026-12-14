-- Nombre genérico (principio activo) del producto, para buscarlo también por él.
ALTER TABLE "producto" ADD COLUMN "nombre_generico" TEXT NOT NULL DEFAULT '';
CREATE INDEX "producto_nombre_generico_idx" ON "producto"("nombre_generico");
