# Sistema POS Multitiendas — Diagnóstico del caso de mostrador (Repuestos)

Fecha: 15/12/2026 · Sin cambios de código.

**Cómo se comprobó.** Compilé backend y frontend actuales (incluye tus cambios sin commit en login/estilos) en una carpeta temporal, con una base nueva fuera del repositorio. Registré una tienda **Repuestos** desde la pantalla de registro, creé dos versiones de vehículo (Volvo FH 420 D13A 2012–2018 y Scania R420 DC12 2008–2013) y tres repuestos:

| Código | Parte | OEM | Equivalentes cargados | Ubicación | Stock |
|---|---|---|---|---|---|
| FA-001 | LF3000 | 21707134 | P550779, W11102 | Estante B2 | 0 |
| FA-002 | P550779 | 21707134 | LF3000 | Estante C1 | 3 |
| FR-010 | AF26400 | 1869992 | — | Estante A4 | 4 |

Luego recorrí búsqueda, cotización, aprobación y cobro por la interfaz y por la API. Las marcas **[ejecutado]** y **[código]** indican de dónde sale cada conclusión.

## Rubro, módulos y permisos

- **Rubro**: `Tienda.rubro`, fijo desde el registro (`backend/src/sistema/tiendas/tienda.service.ts`).
- **Módulos**: el manifiesto (`backend/src/rubros/repuestos/repuestos.manifest.ts`) da los valores iniciales; `OpcionTienda` los personaliza; `perfil()` en `backend/src/sistema/rubros/perfil.ts` los combina y fuerza `vehiculos=false` fuera de Repuestos.
- **Permisos**: son una capa aparte (`@RequierePermiso`). El servidor exige el módulo con `@RequiereModulo` en Cotizaciones, Servicios y Vehículos, y con `exigirModulo` al vender servicios, convertir cotizaciones y registrar vencimientos en compras **[código]**. Al registrar Repuestos quedó `cotizaciones, vehiculos, sinStock = true` y `servicios, vencimientos, empaques = false` **[ejecutado: GET /api/tienda]**.

## El caso paso a paso

| # | Paso del vendedor | Estado | Evidencia |
|---|---|---|---|
| 1 | Buscar por **OEM** (21707134) | ✅ Funciona. Aparecen FA-001 y FA-002 con marca, parte, OEM, ubicación y stock | [ejecutado] `rubros/repuestos/productos/busqueda.ts`, `ventas.service.ts → buscarProductos` |
| 2 | Buscar por **código equivalente** (W11102) | ⚠️ Solo aparece FA-001 **Agotado**. FA-002, que comparte el OEM y tiene 3 en stock, no aparece | [ejecutado] Captura de Nueva venta. `ReferenciaRepuesto` guarda códigos sueltos y no vincula productos (`schema.prisma`) |
| 3 | Ver los **equivalentes** de una pieza | ❌ No existe en venta ni en cotización. Solo se ven en la ficha del producto, como texto | [código] `BuscadorProductos.tsx`, `CotizacionesPage.tsx`, `ProductoFichaModal.tsx:63` |
| 4 | Buscar por **modelo y motor** | ⚠️ Funciona con un fragmento continuo: "volvo", "D13A", "FH 420", "Scania R420". Falla con "volvo d13" y con un año (2015) | [ejecutado] `busqueda.ts` usa un solo `contains`, sin separar palabras ni comparar el rango de años |
| 5 | **Comprobar la compatibilidad** | ❌ El resultado no indica con qué vehículo coincidió. Para confirmarla hay que salir a Repuestos o Vehículos, que piden el permiso `productos` | [código] `config/navegacion.ts:40-41`, `vehiculos.module.ts` (`@RequierePermiso('productos')`) |
| 6 | **Stock y ubicación** | ✅ Se muestran en venta y cotización. En venta, la ubicación aparece en el campo `nombreGenerico` reutilizado de Farmacia | [ejecutado] `ventas.service.ts:69` |
| 7 | **Cotizar** | ✅ Se emite. Permite cotizar FA-001 con stock 0, sin aviso, porque `sinStock` viene activado | [ejecutado] `cotizaciones.service.ts:90` |
| 8 | **Aprobar** | ✅ PENDIENTE → APROBADA | [ejecutado] |
| 9 | **Convertir en venta** | ✅ Con caja abierta: venta N.º 1, stock de FA-002 de 3 a 1 y cotización CONVERTIDA. Sin caja devuelve "Abre tu caja antes de vender". La cotización de FA-001 sin stock se bloquea **recién al cobrar** ("quedan 0 unidades") | [ejecutado] `cotizaciones.service.ts → convertir`, `ventas.service.ts → registrar` |

## Dónde se detiene o sale del flujo

1. **Punto de bloqueo principal (pasos 2-3).** Si el cliente trae un código equivalente, el sistema ofrece una pieza agotada y oculta la alternativa en stock. Para encontrarla, el vendedor tiene que deducir el OEM y buscar otra vez.
2. **Salida obligada (paso 5).** La compatibilidad no se ve en el mostrador. Hay que abrir la ficha en Repuestos o la página Vehículos, y un vendedor sin permiso `productos` no puede.
3. **Bloqueo tardío (pasos 7 y 9).** Se puede cotizar sin stock y aprobar la cotización. El rechazo llega en el cobro, con el cliente presente.

## Restos de Farmacia en Repuestos

- Ficha del producto: siempre muestra **"Próximo vencimiento"**, la pestaña **Lotes** y el texto "sale primero el lote que vence antes" (`ProductoFichaModal.tsx:28, 76, 136`). **[código]**
- Buscador de venta: icono `fa-medkit` como foto genérica y comentarios de medicamentos y lotes (`BuscadorProductos.tsx:19-21, 106`). **[ejecutado]**
- Menú: Repuestos usa el icono `medkit` (`navegacion.ts:41`). **[código]**
- Contrato de la API: parte, OEM y ubicación viajan en `nombreGenerico`; la marca, en `laboratorio` (`ventas.service.ts:69-71`). Funciona, pero impide mostrar cada dato por separado. **[código]**
- Laboratorios ya no aparece en Catálogos. **[ejecutado]**

## Otros hallazgos

- Cotizaciones no usa los widgets compactos de BITSYS/Ace como Nueva venta: los resultados se muestran como botones de texto plano y no hay foco ni teclado. **[ejecutado, captura]**
- Al final del registro, el botón dice "Guardar e iniciar sesión", pero lleva al login y hay que escribir la clave de nuevo. **[ejecutado]**
- No revisé el modo oscuro durante el registro. Queda pendiente para cuando se toque esa pantalla.

## Primera mejora propuesta para Repuestos

**"Equivalentes en el mostrador".** Al buscar en Nueva venta o en Cotizaciones por OEM, número de parte o código equivalente, el sistema muestra en una sola lista la pieza encontrada y todas sus equivalentes. Cada fila indica stock, ubicación, marca, precio y la compatibilidad que coincidió.

Alcance técnico, a validar antes de implementar:
- Backend, en `rubros/repuestos`: una regla de equivalencia que agrupe productos que compartan OEM o cuyo número de parte o código figure en las referencias del otro, en ambas direcciones. Un solo servicio de búsqueda para venta y cotización, con campos propios (`repuesto: {parte, oem, ubicacion, marca, equivalentes, compatibles}`) en lugar de `nombreGenerico` y `laboratorio`. Farmacia conserva su forma actual.
- Frontend, en `rubros/repuestos`: una fila de resultado compacta, reutilizada por `BuscadorProductos` y `CotizacionesPage`. Sin cambios en el esquema.
- Verificar Farmacia: búsqueda por nombre genérico y código de barras en venta y compra.

**Criterio de aceptación (como vendedor):**
1. En **Nueva venta** escribo `W11102`. Veo **FA-001 (Agotado, Estante B2)** y, debajo y marcada como equivalente, **FA-002 (3 en stock, Estante C1, MarcaB, Bs 130)**. Con Enter o un clic la agrego al carrito sin salir de la pantalla.
2. En **Cotizaciones** escribo `W11102` y obtengo el mismo resultado. Puedo cotizar FA-002, aprobarla y cobrarla, y el stock baja de 3 a 2.
3. Cada resultado muestra el vehículo compatible (por ejemplo, "Volvo FH 420 D13A 2012–2018"), sin abrir Repuestos ni Vehículos y con un usuario que solo tiene permisos de venta y cotización.
4. En una tienda Farmacia, buscar por nombre genérico sigue dando los mismos resultados que hoy.

Siguientes candidatas: búsqueda por varias palabras y año ("volvo d13 2015"), aviso de stock al cotizar o aprobar, y quitar los vencimientos y lotes de la ficha en Repuestos.
