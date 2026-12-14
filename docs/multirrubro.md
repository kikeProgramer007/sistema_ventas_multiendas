# Tiendas y rubros

Cada instalación administra una tienda. Los identificadores de instalación, el archivo de licencia y la ruta de datos siguen siendo los de la instalación original. No se admite que distintas tiendas compartan una base.

## Primera instalación

Desde backend, ejecutar después de instalar las dependencias y antes de abrir el frontend.

```powershell
npx prisma generate --config prisma7.config.ts
npm run build
npm run preparar-base
npm run start:prod
```

El frontend debe estar compilado con npm run build desde frontend o ejecutarse mediante Vite. El instalador de Windows realiza la preparación de la base. En la PC principal usar http://localhost:3000 y crear el administrador y la tienda. El registro solo acepta conexiones locales directas. Los colaboradores ingresan después por la red.

## Actualizaciones

Antes de actualizar, cerrar el servicio y conservar un respaldo verificable de la base y la configuración. El instalador aplica las migraciones pendientes. En desarrollo, usar preparar-base con la versión compilada actual. Si hay usuarios, se registra la instalación anterior como Farmacia y se conservan las credenciales. Nunca usar cargar-demo para inicializar datos de un cliente.

## Configuración

Los perfiles se definen en backend/src/sistema/rubros/perfil.ts. El registro guarda las opciones en opcion_tienda. Los permisos de usuario se aplican además de los módulos habilitados. Servicios y Cotizaciones tienen controles de acceso del lado del servidor. Vencimientos y empaques modifican la interfaz de captura. El inventario mantiene lotes y validaciones de fechas previamente registradas. Recargar las demás pantallas al cambiar módulos.

Producto conserva código, precios, stock, tipo y presentación. La presentación se comparte como unidad comercial. ProductoFarmacia contiene nombre genérico y laboratorio. ProductoRepuesto contiene parte, OEM, procedencia y referencias a marca y ubicación. Los códigos equivalentes y las aplicaciones se ingresan separados por comas. Cada aplicación conserva su etiqueta en VersionVehiculo. La clasificación por modelo, motor y años es opcional y no se infiere del texto.

## Organización del proyecto

- backend/src/core contiene acceso a datos, autenticación, permisos, guards, auditoría y eventos.
- backend/src/sistema agrupa la instalación, tiendas, opciones, configuración y servicios de la instalación.
- backend/src/comercial contiene las operaciones comunes. Cotizaciones tiene controlador, esquemas, tipos, servicio y módulo propios. Ventas confirma el cobro y la conversión en una misma transacción.
- backend/src/rubros contiene los manifiestos y las reglas específicas. Los valores predeterminados se declaran en los manifiestos y las personalizaciones se guardan en OpcionTienda. OpcionSistema separa módulos y funcionalidades mediante la columna clase.
- frontend/src/app organiza rutas, proveedores y diseño general. Las pantallas comunes residen en features. Los campos y filtros por rubro están en rubros.
- El alta de tienda y los cambios de opciones generan registros de auditoría. La sesión comprueba la membresía en UsuarioTienda.

## Alcance del esquema

La migración 20261214150000_normalizacion conserva las claves de los productos y realiza una verificación de integridad referencial antes de confirmar. La tabla Tienda conserva la restricción de una sola tienda. Las principales entidades comerciales tienen tienda_id. Los detalles heredan la tienda del documento. Antes de habilitar sucursales se requieren selección explícita de tienda y consultas, índices únicos y autorización por tienda en todas las operaciones. No basta con quitar la restricción SQL.

## Cotizaciones

Se emiten por unidad, sin reservar existencias. La aprobación permite cobrar con caja abierta y permiso de nueva venta. El servidor compara el precio actual con el cotizado. Ante diferencias, duplicar la cotización y volver a seleccionar los productos modificados. La venta y el cambio a CONVERTIDA se confirman en la misma transacción.

La impresión permite guardar como PDF desde el navegador. WhatsApp abre un resumen de texto para que el vendedor decida si lo envía.

## Perfiles, vehículos y cotizaciones

En Configuración → Personalización se pueden restaurar los valores iniciales de cada rubro antes de guardar. Se mantienen los registros anteriores. Los cambios se aplican en el servidor y las demás terminales deben recargar. La sección de inventario de este panel se refiere a la captura de vencimientos y a ofrecer presentaciones por empaque. Los lotes ya registrados mantienen sus controles.

En Repuestos, Vehículos permite crear versiones o clasificar una etiqueta registrada anteriormente. La etiqueta identifica la versión y permanece estable para conservar las relaciones. Es posible buscar por modelo o motor desde ventas y elegir versiones en la ficha del producto.

El permiso Cotizaciones permite editar borradores vigentes con control de revisión. Guardar reinicia la vigencia. Los documentos emitidos se duplican para cambiarlos. La validez inicial se configura entre 1 y 365 días. El resumen de Inicio muestra pendientes y aprobadas vigentes. Reportes → Cotizaciones requiere además acceso a Reportes.

El instalador conserva el identificador de Windows, directorios de datos y nombre técnico del servicio para actualizar instalaciones anteriores. El paquete generado no contiene la base de desarrollo.
