-- Identificador único de la instalación: el lanzador de colaboradores lo usa para reconocer a su servidor.
-- Se llena al preparar la base (o la primera vez que se consulta).
ALTER TABLE "configuracion" ADD COLUMN "instalacion_id" TEXT NOT NULL DEFAULT '';
