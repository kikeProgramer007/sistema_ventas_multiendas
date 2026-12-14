ALTER TABLE tienda ADD COLUMN dias_cotizacion INTEGER NOT NULL DEFAULT 7 CHECK(dias_cotizacion BETWEEN 1 AND 365);
ALTER TABLE cotizacion ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
INSERT INTO opcion_sistema(codigo,clase,nombre) VALUES
('vehiculos','FUNCIONALIDAD','Compatibilidad vehicular'),
('sinStock','FUNCIONALIDAD','Cotizar sin existencias');
INSERT INTO opcion_tienda(tiendaId,codigo,habilitada) SELECT id,'vehiculos',rubro='REPUESTOS' FROM tienda;
INSERT INTO opcion_tienda(tiendaId,codigo,habilitada) SELECT id,'sinStock',1 FROM tienda;
