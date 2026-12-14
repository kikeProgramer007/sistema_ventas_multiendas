-- Ícono del servicio (FontAwesome del template) para mostrarlo en la caja.
ALTER TABLE "servicio" ADD COLUMN "icono" TEXT NOT NULL DEFAULT 'medkit';

-- Ícono inicial según el nombre de los servicios que ya existen (después se puede cambiar).
UPDATE "servicio" SET "icono" = 'eyedropper' WHERE lower("nombre") LIKE '%inyec%';
UPDATE "servicio" SET "icono" = 'stethoscope' WHERE lower("nombre") LIKE '%consult%';
UPDATE "servicio" SET "icono" = 'flask' WHERE lower("nombre") LIKE '%laborat%' OR lower("nombre") LIKE '%análisis%' OR lower("nombre") LIKE '%analisis%';
UPDATE "servicio" SET "icono" = 'scissors' WHERE lower("nombre") LIKE '%uña%' OR lower("nombre") LIKE '%UÑA%' OR lower("nombre") LIKE '%punto%';
UPDATE "servicio" SET "icono" = 'file-text-o' WHERE lower("nombre") LIKE '%certific%' OR lower("nombre") LIKE '%receta%';
UPDATE "servicio" SET "icono" = 'tint' WHERE lower("nombre") LIKE '%suero%' OR lower("nombre") LIKE '%glucosa%' OR lower("nombre") LIKE '%glicemia%';
UPDATE "servicio" SET "icono" = 'cloud' WHERE lower("nombre") LIKE '%nebuliz%';
UPDATE "servicio" SET "icono" = 'heartbeat' WHERE lower("nombre") LIKE '%presi%';
UPDATE "servicio" SET "icono" = 'balance-scale' WHERE lower("nombre") LIKE '%peso%' OR lower("nombre") LIKE '%talla%';
UPDATE "servicio" SET "icono" = 'female' WHERE lower("nombre") LIKE '%implante%' OR lower("nombre") LIKE '%anticoncep%';
UPDATE "servicio" SET "icono" = 'medkit' WHERE lower("nombre") LIKE '%curaci%';
