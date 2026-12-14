-- Conservar las categorías personalizadas y respetar las bajas anteriores.
WITH nuevas(nombre) AS (
    VALUES ('Devolución de viáticos'),
           ('Devolución de anticipo'),
           ('Reembolso de gastos'),
           ('Alquiler de espacio'),
           ('Préstamo recibido')
)
INSERT INTO categoria_ingreso (nombre)
SELECT nuevas.nombre FROM nuevas
WHERE NOT EXISTS (
    SELECT 1 FROM categoria_ingreso c
    WHERE trim(c.nombre) = nuevas.nombre COLLATE NOCASE
);
