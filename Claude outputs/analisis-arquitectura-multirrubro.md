# Análisis de arquitectura y modelo de datos: POS Multitiendas (Multirrubro)

Fecha: 15/12/2026. Solo análisis, sin cambios de código. Revisé `backend/prisma/schema.prisma`, las 29 migraciones, `backend/src/comercial`, `backend/src/rubros`, `backend/src/sistema`, el registro inicial y las pantallas en `frontend/src/features` y `frontend/src/rubros`, con `docs/multirrubro.md` como contexto.

## Veredicto

**La arquitectura cumple el objetivo de forma parcial y no necesita una reestructuración de fondo.** El modelo de datos va en la dirección correcta: un núcleo comercial común con tablas de extensión por rubro y una base por instalación. Lo que falla es que la separación por carpetas no se respeta en las dependencias. Hoy el código común (`comercial`, `shared`) importa y ejecuta código de cada rubro, y no al revés. Además, las pruebas automáticas de venta e inventario solo corren como Farmacia. Por eso un cambio "de Repuestos" llega a la Farmacia y no hay nada que lo detecte. Las dos cosas se corrigen con cambios acotados.

---

## 1. Nivel de independencia actual, capa por capa

| Capa | ¿Separado? | Evidencia |
|---|---|---|
| Carpetas | Sí | `backend/src/rubros/{farmacia,repuestos}`, `frontend/src/rubros/{farmacia,repuestos}` |
| Configuración por rubro | Sí, bien resuelto | Manifiestos `rubros/*/…manifest.ts` → `sistema/rubros/perfil.ts` → `OpcionTienda`. El servidor aplica `exigirModulo` y `@RequiereModulo` (Cotizaciones, Servicios, Vehículos) |
| Modelo de producto | Sí | `Producto` (común) + `ProductoFarmacia` / `ProductoRepuesto` (1:1, `onDelete: Cascade`) |
| Reglas de inventario | Común y centralizada (bien) | `comercial/inventario/inventario.ts` no tiene ramas por rubro |
| Dependencias de código | **No** | Lo común importa lo específico: `shared/utilidades/busqueda-productos.ts:1`, `comercial/productos/productos.service.ts:2-3,68`, `comercial/catalogos/catalogos.module.ts:3-4` |
| Reglas de negocio | Parcial | Ramas binarias `rubro === 'REPUESTOS'` dentro de lo común: `productos.service.ts:136,258,278`, `importacion.service.ts:202,470,549`, `perfil.ts:18` |
| Consultas | **No** | La búsqueda de Farmacia ejecuta los subqueries vehiculares en cada tecla (ver caso 1) |
| Migraciones | No (una sola cadena) | `20261214150000_normalizacion` mueve datos con `WHERE EXISTS(… rubro='FARMACIA')` y `… rubro='REPUESTOS'`. Las tablas vehiculares se crean también en las bases de Farmacia |
| Pruebas | **No** | `test/utils/app-de-prueba.ts:85` crea siempre la tienda `FARMACIA`. `ventas.e2e-spec` e `inventario.e2e-spec` nunca corren como Repuestos |
| Frontend | Parcial | Hay unas 27 ramas `esRepuestos()` / `perfil.x` en `features/` y `config/`. La mayoría son textos de ejemplo, que no tienen riesgo. `features/tienda/perfil.ts` es una variable global que arranca en `FARMACIA` por defecto |

---

## 2. Caso 1: error en la búsqueda de repuestos por modelo y motor

### Recorrido de pantalla a base de datos

1. **Pantalla:** `frontend/src/features/ventas/BuscadorProductos.tsx` (no está en `rubros/`, es la misma para los dos rubros) → `GET /api/ventas/productos?q=…`
2. **Controlador:** `comercial/ventas/ventas.controller.ts:38` → `VentasService.buscarProductos` (`ventas.service.ts:52`)
3. **Filtro:** `filtroBusquedaProducto(q)` en `shared/utilidades/busqueda-productos.ts:9`. Su `OR` **siempre** incluye `filtroRepuesto(q)` (`rubros/repuestos/productos/busqueda.ts`)
4. **Consulta:** Prisma genera subconsultas `EXISTS` sobre `producto_repuesto`, `referencia_repuesto`, `aplicacion_vehicular`, `version_vehiculo`, `modelo_vehiculo` y `marca_vehiculo`
5. **Orden:** `compararRelevancia` (mismo archivo). Solo pondera código, descripción y nombre genérico. Un producto que coincide solo por vehículo queda en el nivel 5, entre 200 candidatos traídos **sin `orderBy`**, y luego se recorta a 15

La misma búsqueda está implementada en tres lugares más:
- **Cotizaciones** reutiliza `ventas.buscarProductos` (`cotizaciones.service.ts:15`). Esto está bien.
- **Compras** usa `filtroBusquedaProducto` (`compras.service.ts:67`). También está bien.
- **Listado de Productos** arma su propio `OR` con `filtroRepuesto` (`productos.service.ts:96-105`). Es una copia.
- **Pantalla Vehículos** filtra en memoria con `textoVersion` (`rubros/repuestos/vehiculos/vehiculos.module.ts`). Es una tercera lógica.

### Dónde interviene el desarrollador

- Si el error está en el criterio de coincidencia, se corrige en `rubros/repuestos/productos/busqueda.ts`. Una causa probable, que **requiere prueba**: buscar "Volvo D13" no encuentra nada, porque `contains` compara el texto completo contra un solo campo a la vez (modelo **o** motor) y no lo divide en palabras.
- Si el error está en el orden o en el recorte, se corrige en `shared/utilidades/busqueda-productos.ts`, que es código compartido.
- Si la causa son versiones sin clasificar (`VersionVehiculo.modeloId = null`), no es un error de código sino de datos. Se resuelve en la pantalla Vehículos.
- Además, hay que repetir el arreglo en `productos.service.ts` para que el listado se comporte igual. Es fácil olvidarlo.

### ¿Afecta a una Farmacia?

**Sí puede afectarla.** El código vehicular se ejecuta en cada búsqueda de la Farmacia (paso 3), aunque sus tablas estén vacías. Hoy no cambia los resultados porque `repuesto: { is: … }` es falso cuando no existe la ficha. Pero cualquier corrección que:
- toque `busqueda-productos.ts` o `compararRelevancia` (por ejemplo, dividir el texto en palabras) cambia directamente el resultado y el orden de la Farmacia;
- reestructure el `OR` (por ejemplo, sacar una condición al nivel `AND`) puede vaciar o inundar los resultados de la Farmacia;
- agregue un índice o cambie la clave de `version_vehiculo` llega con una migración que también corre en la base de la Farmacia (ver §5);
- encarezca la consulta vuelve más lenta la caja de la Farmacia.

Para que la respuesta fuera "no le afecta", `filtroRepuesto` solo debería entrar en la consulta cuando el rubro activo es Repuestos.

---

## 3. Caso 2: error en el cálculo de existencias al confirmar una venta

### Recorrido

1. **Pantalla:** `features/ventas/NuevaVentaPage.tsx` / `PanelCobro.tsx` → `POST /api/ventas`. En Repuestos también se llega desde la conversión de una cotización aprobada (`registrar(dto, usuario, cotizacionId)`).
2. **Servicio:** `VentasService.registrar` (`ventas.service.ts:104`) arma una transacción.
3. **Inventario:** `descontarFefo` (`inventario.ts`) → `asegurarCoberturaLotes` → `lote.updateMany` con la guarda `existencia >= tomado` → `sincronizarExistencia`, que reescribe `producto.existencia` y `producto.proximo_vencimiento`.
4. **Tablas:** `lote`, `producto`, `detalle_venta` (con `loteId` = **solo el primer lote** consumido).

### Dónde debe vivir la corrección

En `comercial/inventario/inventario.ts`. Este es el mejor ejemplo de separación correcta del proyecto: una sola regla ("el stock vive en los lotes y `existencia` es su suma"), sin ramas por rubro. Repuestos usa la misma regla con lotes sin vencimiento.

El riesgo está en que **no todo pasa por ese archivo**. Hay escrituras de stock por fuera:
- `importacion.service.ts:455-466` escribe `existencia` directamente y después llama a `asegurarCoberturaLotes`;
- `compras.service.ts:346-350` (compras anteriores a los lotes) descuenta `producto.existencia` sin tocar lotes;
- `ventas.service.ts:244-247` (anulación) devuelve **todas** las unidades de una línea al lote `partes[0]`, aunque la venta haya consumido varios lotes. En Farmacia eso mueve unidades a otra fecha de vencimiento. En los dos rubros distorsiona el costo por lote. Lo deduje leyendo el código y **requiere prueba de ejecución** para confirmarlo.

### Cómo saber qué verificar

La matriz sale de buscar quién llama a las funciones de `inventario.ts`:

| Flujo | Farmacia | Repuestos |
|---|---|---|
| Venta normal (FEFO) | varios lotes, lote vencido no se vende, venta por tira | lote implícito sin vencimiento, empaque `PAR` |
| Anulación con devolución | devolución en varios lotes, `proximoVencimiento` | costo del lote |
| Cotización → venta | no aplica (módulo apagado) | cotización hecha con `sinStock` y convertida sin stock suficiente |
| Compra y anulación de compra | con vencimiento | sin vencimiento |
| Ajuste y su vista previa (`ajustarLotes`) | ✓ | ✓ |
| Importación inicial | ✓ | ✓ |
| Reportes de vencidos/faltantes, tablero, avisos de stock | ✓ | faltantes |

Hoy las pruebas automatizadas cubren solo la columna Farmacia (`app-de-prueba.ts:85`). `test/multirrubro.e2e-spec.ts` cubre en Repuestos el registro, los productos, los vehículos y las cotizaciones, pero **no ventas, anulaciones ni búsqueda por vehículo**.

---

## 4. Bien separado frente a acoplamiento con consecuencia concreta

**Bien separado (conservar):**
- Manifiestos, `OpcionTienda` y `perfil()`, con controles del lado del servidor (`modulo.guard.ts`, `exigirModulo` dentro de transacciones de venta y compra).
- `ProductoFarmacia` / `ProductoRepuesto` como extensiones 1:1 de `Producto`.
- `inventario.ts`: una regla común, con concurrencia protegida (`updateMany` con guarda).
- `rubros/repuestos/vehiculos/vehiculos.module.ts`: un módulo autocontenido con permiso y módulo propios.
- Registro (`tienda.service.ts:registrar`): una sola transacción, rubro validado con `z.enum`, opciones tomadas del manifiesto y auditoría.
- Respaldo con `VACUUM INTO` (`respaldos.service.ts`).

**Acoplamientos con consecuencia en producción:**
1. **La búsqueda común ejecuta código de Repuestos** (caso 1). Consecuencia: el arreglo de un rubro se despliega y se ejecuta en el otro.
2. **El código común conoce cada rubro.** `productos.service.ts` decide con `Boolean(dto.repuesto) !== (rubro === 'REPUESTOS')`: todo lo que no es Repuestos se trata como Farmacia. Consecuencia: un tercer rubro obliga a editar `comercial` en varios archivos, y cada edición toca a los dos rubros existentes.
3. **Los controladores de Farmacia viven en un módulo común.** `CatalogosModule` registra Laboratorios y Presentaciones desde `rubros/farmacia`. Consecuencia: `/api/laboratorios` responde también en Repuestos. Solo el menú lo oculta (`navegacion.ts:60`), no el servidor.
4. **Tres implementaciones de búsqueda.** Consecuencia: un arreglo en la caja no llega al listado de Productos ni a la pantalla Vehículos.
5. **`id: 1` fijo** en `productos.service.ts:136` e `importacion.service.ts:202,549`, en lugar de `TIENDA_ACTUAL`. Hoy no tiene efecto, pero es una trampa el día que haya varias tiendas.
6. **Perfil global en el frontend con valor por defecto `FARMACIA`.** Las pantallas no se actualizan solas al cambiar las opciones (la documentación pide recargar). Consecuencia: una terminal abierta sigue mostrando módulos ya apagados hasta que se recarga. El servidor los bloquea igual, pero el cajero ve un error.

---

## 5. Base de datos

### A. Dónde se guardan los datos de cada tienda (hoy: una base SQLite por instalación)

**Ventajas reales:**
- **Respaldo y restauración triviales:** un archivo (`VACUUM INTO`). Restaurar una tienda no afecta a ninguna otra.
- **Aislamiento total:** no existe riesgo de que una tienda vea datos de otra, aunque las consultas no filtren por `tienda_id`. Hoy **ninguna consulta lo hace**: `tiendaId` no aparece en ningún servicio fuera de `sistema/tiendas`.
- **Actualización a su ritmo:** cada cliente migra cuando instala la nueva versión.
- **Operación sin internet** y sin servidor central.

**Límites:**
- **Hay que poder actualizar desde cualquier versión antigua.** Cada base recorre la cadena completa de migraciones en la PC del cliente. `sistema/instalacion/migraciones.ts` decide cómo envolver cada migración en una transacción **según su nombre, escrito a mano** (`'20261214150000_normalizacion'`, `'…_multirrubro'`, `'…_opciones_cotizacion'`). La próxima migración que reconstruya tablas y no se agregue a esa lista correrá sin la protección adecuada.
- No hay reportes consolidados entre tiendas.
- SQLite admite un solo escritor a la vez. Alcanza para una red local con pocas cajas.

**Si una instalación administrara varias tiendas**, el cambio de fondo no es quitar `CHECK (id = 1)`:
- **El stock está al nivel equivocado.** `Producto.existencia` y `Lote` no tienen tienda. Con sucursales, el stock pertenece a la combinación (producto, tienda). Ese sería el cambio más grande del esquema.
- Habría que decidir si el catálogo se comparte. Hoy `Producto.codigo` es `@unique` global, mientras que `Marca`, `Ubicacion`, `MarcaVehiculo`, `VersionVehiculo`, `CategoriaGasto`, `CategoriaIngreso`, `Lote` y `Notificacion` no tienen `tienda_id`.
- Todas las consultas, índices únicos y permisos tendrían que filtrar por tienda (la documentación ya lo dice).
- **Se pierde la restauración por tienda:** restaurar el archivo devuelve atrás a todas las sucursales a la vez.

La alternativa más barata para este proyecto sería **una base por tienda, aunque estén en el mismo servidor**, con un consolidado de reportes aparte. Conserva todas las ventajas de hoy. Recomiendo no construir nada hasta que exista un cliente concreto con sucursales, y no tomar los `tienda_id` actuales como preparación real: hoy son columnas con `DEFAULT 1` que nadie consulta.

### B. Cómo modelar los rubros: esquema común con extensiones o esquemas independientes

**Recomiendo mantener el esquema común con tablas comerciales compartidas y tablas específicas por rubro**, que es lo que ya existe, y endurecer las reglas de cómo se agregan las migraciones.

| Concepto | Dónde debería vivir | Por qué |
|---|---|---|
| Producto: código, precios, stock, tipo, presentación | Común (`producto`) | Ventas, caja, cotizaciones, reportes y compras funcionan igual sin saber el rubro |
| Genérico y laboratorio | `producto_farmacia` | Solo Farmacia |
| Parte, OEM, marca, ubicación, equivalentes | `producto_repuesto`, `referencia_repuesto` | Solo Repuestos |
| Lotes | **Común** (`lote`) | El stock y el costo por compra sirven a los dos. En Repuestos permiten conocer el costo real de cada ingreso |
| Vencimiento | **Columna opcional del lote común** | Es una capacidad (`vencimientos`), no un rubro: una ferretería con pinturas también la usaría. `producto.proximo_vencimiento` es una copia aceptable porque admite nulo; lo que corresponde ocultar es la interfaz |
| Compatibilidad vehicular | `version_vehiculo` y relacionadas | Solo Repuestos. Ojo: la clave primaria es el texto `etiqueta`, así que renombrar una versión obliga a cascadas |

**Lo que ganaríamos con esquemas y migraciones independientes por rubro:** una migración de Repuestos nunca tocaría una base de Farmacia, y cada base solo tendría sus tablas.

**Lo que costaría en este proyecto:** casi todas las 29 migraciones son comunes (caja, gastos, ingresos, lotes, cotizaciones, sonidos…). Habría que escribir cada cambio común dos veces, mantener dos `schema.prisma` o dos clientes generados, y los servicios comunes quedarían tipados contra dos modelos distintos. Es justo lo contrario de "un proyecto que podamos entender y mantener años".

**El beneficio se puede obtener casi gratis con tres reglas:**
1. Una migración de rubro solo crea o altera **sus** tablas.
2. **No más migraciones de datos con ramas por rubro** como las de `normalizacion`. Si hace falta, que lo haga código con pruebas, no SQL condicional.
3. Probar cada actualización partiendo de una base real de Farmacia y de una de Repuestos.

---

## 6. Recomendación

### Conservar
Una base por instalación, el esquema común con extensiones 1:1, `inventario.ts` como única regla de stock, manifiestos + `OpcionTienda` + controles en el servidor, el registro inicial y el módulo de vehículos autocontenido.

### Primeros cambios, por orden de impacto
1. **Invertir la dependencia de la búsqueda.** `filtroRepuesto` (y el filtro por genérico de Farmacia) solo deben entrar cuando el rubro activo los necesita. El paso pequeño es condicionar el `OR` con el perfil. El paso completo es un "contrato de rubro" en el backend (filtro de búsqueda, armado de la ficha, mapeo de importación, controladores propios) que `comercial` consulta sin conocer los nombres de los rubros. Así se cierra la respuesta del caso 1.
2. **Matriz de pruebas por rubro.** Que `crearAppDePrueba` acepte el rubro, y correr `ventas`, `inventario`, anulación y búsqueda con `it.each(['FARMACIA','REPUESTOS'])`. Agregar una prueba de actualización desde una base guardada de cada rubro. Es lo que responde "qué verificar" en el caso 2.
3. **Toda escritura de stock por `inventario.ts`.** Llevar ahí la importación y la anulación de compras antiguas. Verificar y, si se confirma, corregir la devolución en varios lotes, guardando qué lotes consumió cada línea de venta.
4. **Una sola búsqueda de productos** para caja, compras, cotizaciones y listado, con relevancia que entienda los campos del rubro.
5. **Endurecer el ejecutor de migraciones.** Decidir el modo de transacción por una marca dentro del archivo y no por una lista de nombres, y aplicar las tres reglas del §5B.
6. **Servidor y frontend por rubro.** Registrar Laboratorios y Presentaciones solo en Farmacia del lado del servidor, usar `TIENDA_ACTUAL` en lugar de `id: 1`, y convertir el perfil del frontend en un contexto que reaccione a los cambios.

### Puede esperar hasta que haya una necesidad concreta
Varias tiendas por instalación (stock por tienda, `tienda_id` obligatorio en consultas e índices), esquemas separados por rubro, migrar a PostgreSQL, cambiar la clave de `VersionVehiculo` y agregar `tienda_id` a marcas, ubicaciones y categorías.

---

## 7. Qué está confirmado y qué requiere ejecución

**Confirmado leyendo el código:**
- las dependencias de `comercial`/`shared` hacia `rubros` (`grep` de importaciones);
- que la búsqueda de Farmacia incluye `filtroRepuesto`;
- las tres implementaciones de búsqueda;
- que ninguna consulta filtra por `tiendaId`;
- las ramas por rubro de las migraciones;
- la lista de migraciones escrita a mano en `migraciones.ts`;
- que las pruebas e2e de ventas e inventario usan solo Farmacia;
- los `id: 1` fijos;
- que los controladores de Farmacia se registran en `CatalogosModule`.

**Requiere prueba de ejecución:**
- si "Volvo D13" falla por la comparación de texto completo;
- el impacto real en el rendimiento de la búsqueda de Farmacia;
- la distorsión de lotes al anular una venta que consumió varios lotes;
- si `/api/laboratorios` responde en una tienda de Repuestos;
- el comportamiento de una terminal abierta cuando se apaga un módulo.

**Requiere prueba de actualización:**
- aplicar la cadena completa de migraciones sobre una base antigua real de cada rubro, sobre todo `normalizacion` con instalaciones de Repuestos creadas antes de esa migración, y la reanudación del ejecutor si se interrumpe a mitad.
