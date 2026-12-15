# Plan de desarrollo: dos formas de vender el POS Multitiendas

Fecha: 15/12/2026. Plan para revisar. Todavía no se cambió código.

## Objetivo

Que existan, **con un solo código**, dos formas de vender el sistema:

| | Instalado (como hoy) | En internet (nuevo) |
|---|---|---|
| Dónde corre | PC principal del negocio, red local | Tu servidor; el cliente entra por el navegador |
| Cobro | Pago único, serial por sistema | Suscripción: 30 días de prueba y luego Plan Pro mensual |
| Prueba | 30 días (ya existe) | 30 días desde el alta web |
| Actualizaciones | El cliente instala la versión nueva | Las aplicas tú a todos los clientes |
| Respaldos | En la PC del cliente | Automáticos en tu servidor |

**Decisiones confirmadas:**
- El Plan Pro mensual es **solo para la versión en internet**. La instalada es de pago único y tú la instalas en la PC del cliente (confirmado el 15/12/2026).
- La pasarela de pago queda abierta. Propongo empezar cobrando por QR con confirmación manual desde un panel, igual que hoy activas por WhatsApp, y conectar una pasarela después.

---

## Decisiones de diseño

### 1. Una instancia del sistema por cliente en la nube
Cada cliente de la nube tiene **su propio proceso y su propia base SQLite**, con una dirección del tipo `mitienda.tudominio.com`. Nginx dirige cada dirección a su instancia.

**Por qué así y no una sola base para todos:**
- Ninguna consulta actual filtra por tienda (lo vimos en el análisis). Meter a todos en una base exigiría revisar cada consulta, y un solo olvido mostraría los datos de un cliente a otro.
- La app está hecha para una base: `PrismaService` lee un único `DATABASE_URL`, los eventos en tiempo real (`EventosGateway`) se envían a todas las pantallas conectadas, y el estado de la licencia se guarda en memoria para todo el proceso. Con una instancia por cliente, **nada de eso cambia**.
- Respaldar, restaurar, suspender o borrar un cliente sigue siendo operar sobre un archivo.

**Costo:** cada instancia usa memoria (Node + SQLite, del orden de 100–200 MB, a medir). Para las primeras decenas de clientes alcanza un VPS. El día que sean cientos, se puede pasar a varios clientes por proceso sin tocar las reglas de negocio (fase 5).

### 2. Un mismo mecanismo de "¿puede usar el sistema?": el certificado firmado
Hoy el certificado (`sistema/licencias/certificado.ts`) es perpetuo: solo tiene `sistema`, `serial`, `empresa`, `equipo` y `emitido`. Se agrega una **versión 2** con:
- `modalidad`: `PERPETUA` o `SUSCRIPCION`;
- `plan`: por ejemplo `PRO`;
- `vence`: fecha límite. Vacío en las perpetuas.

| Modalidad | Quién emite el certificado | Cómo se renueva |
|---|---|---|
| Instalado | Tu servidor de licencias, como hoy (serial o código manual) | No vence |
| Nube | El panel de cuentas, al dar de alta y en cada pago | Cada pago emite uno nuevo con `vence` = fin del mes pagado + días de gracia |

`LicenciaGuard` y `LicenciaService.bloqueado()` siguen siendo la única puerta y solo aprenden a leer `vence`. Los certificados v1 que ya vendiste siguen valiendo como perpetuos. En la nube, el certificado se ata a la instancia y no al equipo, porque el "equipo" es tu servidor.

### 3. Un ajuste `MODO=local | nube`
Es una variable de entorno, igual que las que ya existen (`TRUST_PROXY`, `SWAGGER`). En `nube`:
- se apagan las funciones de red local: Compartir acceso e instalador de colaboradores (`sistema/acceso`, `/descargas`), y el aviso de versión nueva (`sistema/actualizaciones`), porque las actualizaciones las haces tú;
- el registro inicial desde localhost (`tienda.controller.ts:20`) se reemplaza por el alta desde el panel;
- la pantalla de licencia muestra el estado de la suscripción y un enlace para pagar, en lugar de pedir un serial;
- los respaldos los hace la plataforma. Conviene mantener el botón "descargar mis datos".

En `local` todo queda exactamente como hoy.

### 4. Un panel de cuentas, separado del POS
Es una aplicación pequeña aparte, o una ampliación de tu servidor de licencias actual (`apilicencias.bitsys.com.bo`), que ya emite certificados. Tiene dos lados:
- **Cliente:** página de alta (negocio, rubro, administrador), estado de la suscripción y pago.
- **Tú:** lista de clientes, confirmar pagos, suspender y reactivar, emitir seriales del modo instalado.

---

## Fases

### Fase 0: Base técnica (antes de publicar en internet)
En la nube, un error publicado llega **a todos los clientes a la vez**. Por eso primero van los cambios del análisis de arquitectura:
1. Pruebas de venta, inventario, anulación y búsqueda para **los dos rubros** (`crearAppDePrueba` con el rubro como parámetro).
2. Que la búsqueda común solo incluya el filtro del rubro activo.
3. Que toda escritura de stock pase por `inventario.ts`, y confirmar el problema de la devolución de una venta que usó varios lotes.
4. Ejecutor de migraciones sin lista de nombres escrita a mano, y una prueba de actualización desde una base real de cada rubro.

**Terminado cuando:** las pruebas e2e pasan en Farmacia y Repuestos, y una base antigua de cada rubro se actualiza sin errores.

### Fase 1: Licencia v2 (sirve para las dos modalidades)
1. Certificado v2 con `modalidad`, `plan` y `vence`, compatible con los v1.
2. `LicenciaService`: estados nuevos `activa`, `por vencer` (aviso X días antes), `en gracia` y `vencida`. Al vencer se bloquea igual que hoy: los datos se conservan y se puede respaldar.
3. Protección contra atrasar el reloj: guardar la última fecha vista y no aceptar fechas anteriores.
4. Pantalla de licencia: mostrar plan, vencimiento y días restantes.
5. Servidor de licencias: emitir certificados v2.

**Terminado cuando:** una instalación con certificado v1 sigue activa, una con v2 vencido se bloquea y una renovada se desbloquea sin perder datos. Todo con pruebas.

### Fase 2: Modo nube en el POS
1. `MODO=nube`: apagar acceso en red, colaboradores, descargas y aviso de versiones, en el backend y en el menú.
2. Script de alta de cliente, que reutiliza la lógica de `TiendaService.registrar`: crea la base, la tienda, el rubro y el administrador. Lo llama el panel, no el navegador.
3. Recepción del certificado de suscripción que envía el panel (archivo o endpoint protegido).
4. Seguridad para internet: `SWAGGER=false`, HTTPS en Nginx, `TRUST_PROXY=true`, `JWT_SECRET` distinto por cliente, cabeceras de seguridad. El límite de intentos de login ya existe (`core/auth/limite-intentos.ts`).
5. Botón "descargar mis datos" (respaldo de la base del cliente).

**Terminado cuando:** dos clientes de prueba, uno de cada rubro, funcionan en el mismo servidor con direcciones distintas, sin ver datos del otro, y en `MODO=local` nada cambió.

### Fase 3: Panel de cuentas y cobro
1. Alta web: datos del negocio, rubro y administrador → crea la instancia → empieza la prueba de 30 días.
2. Estado de la cuenta: prueba, al día, por vencer, vencida.
3. Cobro inicial: el cliente paga por QR y tú confirmas en el panel, que emite el certificado del mes siguiente. Recordatorios antes del vencimiento.
4. Suspensión automática al terminar la gracia. Reactivación al pagar.
5. Cancelación: exportar los datos y borrarlos después de un plazo que definas.
6. Para ti: lista de clientes y emisión de seriales del modo instalado (lo que hoy haces a mano).

**Terminado cuando:** una persona se registra sola, usa la prueba, "paga", se renueva, se suspende por falta de pago y se reactiva, sin que tú toques el servidor.

### Fase 4: Operación en la nube
1. Publicar versiones: respaldo de cada base → migración → reinicio, primero en un cliente de prueba y después en el resto. Si una base falla, esa instancia vuelve a la versión anterior y las demás siguen.
2. Respaldos diarios copiados **fuera** del servidor.
3. Monitoreo: el endpoint `salud` ya existe. Agregar alertas cuando una instancia no responde.
4. Términos de uso y política de datos para el servicio en internet.

### Fase 5: Cuando haga falta (no ahora)
- Varios clientes por proceso, si las instancias consumen demasiada memoria.
- Pasarela de pago automática.
- Sucursales: varias tiendas en una cuenta.

---

## Orden y dependencias

```
Fase 0 ──► Fase 1 ──► Fase 2 ──► Fase 3 ──► Fase 4
                 └─ (Fase 1 ya mejora el modo instalado por sí sola)
```

Las fases 0 y 1 benefician de inmediato a los clientes que ya tienes, incluso si la nube se demora.

## Riesgos a tener presentes
- **Sin internet no hay venta** en la versión en la nube. Hay que decirlo al vender. Para negocios con mala conexión, la instalada sigue siendo la mejor opción.
- **Un error llega a todos.** Por eso la fase 0 va primero y las publicaciones empiezan por un cliente de prueba.
- **Datos de terceros en tu servidor.** Pasas a ser responsable de respaldarlos y protegerlos.

## Pendiente de tu decisión
1. Si el panel de cuentas amplía tu servidor de licencias actual o es un proyecto nuevo. Ese código no está en este repositorio.
2. Dominio y servidor (VPS) donde vivirá la versión en internet.
