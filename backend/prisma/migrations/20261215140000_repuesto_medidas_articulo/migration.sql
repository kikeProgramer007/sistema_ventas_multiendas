-- Repuestos: medidas internas y descripción larga del artículo (el nombre corto sigue en producto.descripcion).
ALTER TABLE "producto_repuesto" ADD COLUMN "medidas" TEXT NOT NULL DEFAULT '';
ALTER TABLE "producto_repuesto" ADD COLUMN "articulo" TEXT NOT NULL DEFAULT '';
