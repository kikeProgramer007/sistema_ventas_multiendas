-- Nombre del empaque que se vende además de la unidad (tira, frasco, sobre…)
ALTER TABLE "producto" ADD COLUMN "empaque" TEXT NOT NULL DEFAULT 'TIRA';
