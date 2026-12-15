-- Lotes de los que salió cada línea de venta. Antes solo se guardaba el primero (detalle_venta.lote_id)
-- y al anular se devolvían todas las unidades a ese lote, aunque la venta hubiera tomado de varios.
-- Las ventas anteriores no tienen filas aquí: su anulación sigue usando detalle_venta.lote_id.
CREATE TABLE "detalle_venta_lote" (
    "detalle_id" INTEGER NOT NULL,
    "lote_id" INTEGER NOT NULL,
    "unidades" INTEGER NOT NULL CHECK ("unidades" > 0),
    "costo_centavos" INTEGER NOT NULL,

    PRIMARY KEY ("detalle_id", "lote_id"),
    CONSTRAINT "detalle_venta_lote_detalle_id_fkey" FOREIGN KEY ("detalle_id") REFERENCES "detalle_venta" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "detalle_venta_lote_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "lote" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "detalle_venta_lote_lote_id_idx" ON "detalle_venta_lote"("lote_id");
