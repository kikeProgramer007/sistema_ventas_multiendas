# Licencias

El sistema se vende con **pago único**. Cada farmacia recibe un **serial**; el sistema se activa
**una sola vez por internet** y desde ahí funciona **sin internet para siempre**.

- Servicio de licencias (proyecto aparte, repositorio `licencias`): **https://apilicencias.bitsys.com.bo**
- Panel de administración: **https://apilicencias.bitsys.com.bo/docs** (botón **Authorize** + `ADMIN_TOKEN` del `.env` del VPS)

---

## 1. Cómo funciona

| Estado | Qué ve el cliente |
|---|---|
| **Prueba** (30 días desde que se instala) | Todo funciona. Arriba: *"Modo prueba: quedan X días · Activar"* (amarillo los últimos 7 días). |
| **Prueba terminada** | Pantalla *"Terminó el período de prueba"*: solo puede activar, descargar un respaldo o cerrar sesión. **Los datos no se tocan.** |
| **Activada** | Todo funciona, sin avisos. En *Configuración → Licencia*: empresa, serial y fecha. |

- **Código de equipo** (`XXXX-XXXX-XXXX-XXXX`): huella del identificador de la placa madre de la PC servidor.
  No cambia al formatear Windows ni al actualizar el sistema. La activación solo vale en esa PC.
- **Certificado**: al activar, el servicio devuelve un certificado firmado (Ed25519) con sistema, serial,
  empresa y código de equipo. El sistema lo verifica **sin internet** con la clave pública que lleva dentro
  (`backend/src/sistema/licencias/clave-publica.ts`). Nadie puede fabricar uno sin la clave privada del servicio.
- **Dónde se guarda**: `C:\ProgramData\Farmacia\licencia.json` (fecha de inicio de la prueba y certificado).
  No se borra al desinstalar ni al actualizar: **las actualizaciones no piden activar de nuevo**.
- **La prueba no se reinicia** borrando `licencia.json`: cuenta desde lo más antiguo entre esa fecha y el
  primer usuario de la base.
- **El nombre de la farmacia** se sigue cambiando en *Configuración*; la empresa de la licencia es solo
  informativa ("Licenciado a").
- **Si el VPS deja de existir**, los sistemas ya activados siguen funcionando. Las activaciones nuevas se
  hacen con el plan B (sección 4).

## 2. Vender: generar el serial

1. Abre **https://apilicencias.bitsys.com.bo/docs** → **Authorize** → pega el `ADMIN_TOKEN`.
2. **Administración: licencias → `POST /api/admin/licencias`** → **Try it out**:
   ```json
   {
     "sistema": "farmacia",
     "empresa": "Farmacia San José",
     "contacto": "Juan Pérez",
     "telefono": "71234567",
     "notas": "Venta 11/12/2026",
     "maxActivaciones": 1
   }
   ```
3. **Execute** → en la respuesta, copia el `serial` (ej: `FARM-7K2QD-M9X4T-H3BZP`).
4. Entrégale al cliente el instalador y el serial.

## 3. Activar en la farmacia

En la PC servidor, con internet: **Activar** (en la barra "Modo prueba", en la pantalla de prueba terminada
o en *Configuración → Licencia*) → pestaña **Con el serial** → pegar → **Activar**.
Al instante vuelve todo a funcionar. Solo quien tiene el permiso **Configuración** puede activar.

Mensajes posibles (vienen del servicio):

| Mensaje | Qué hacer |
|---|---|
| El serial no es válido | Revisar el serial (o es de otro sistema). |
| Este serial ya está activado en otra PC | El cliente cambió de PC: liberar la anterior (sección 5). |
| Este serial fue desactivado | Se revocó en el panel. |
| No se pudo conectar con el servidor de licencias | Sin internet: usar el plan B (sección 4). |

## 4. Plan B: activar sin internet

1. En **Activar → Sin internet**, el cliente copia el **código de equipo** y te lo envía (botón WhatsApp).
2. Tú generas el código de activación, de una de estas dos formas:
   - **Con el panel** (queda registrado): `POST /api/admin/activaciones/manual`
     ```json
     { "serial": "FARM-7K2QD-M9X4T-H3BZP", "equipo": "DF69-79C8-409B-4100" }
     ```
     Copia el `certificado` de la respuesta.
   - **Sin el VPS** (en tu PC, con la clave privada; no queda registrado), desde la carpeta `licencias`:
     ```powershell
     npm run activacion-manual -- --sistema farmacia --serial FARM-7K2QD-M9X4T-H3BZP --empresa "Farmacia San José" --equipo DF69-79C8-409B-4100
     ```
3. Le envías ese código; él lo pega en **Sin internet → Código de activación** → **Activar**.

## 5. Tareas del panel

| Qué | Ruta |
|---|---|
| Ver licencias (buscar por empresa, serial, contacto o teléfono) | `GET /api/admin/licencias?sistema=farmacia&buscar=san jose` |
| Ver una licencia y en qué PC se activó | `GET /api/admin/licencias/{id}` |
| El cliente cambió de PC: liberar la anterior | `POST /api/admin/activaciones/{id}/liberar` (el `id` de la activación) |
| Permitir más de una PC con el mismo serial | `PATCH /api/admin/licencias/{id}` `{ "maxActivaciones": 2 }` |
| Revocar un serial | `PATCH /api/admin/licencias/{id}` `{ "estado": "revocada" }` (las PCs ya activadas siguen funcionando: el certificado no depende del VPS) |

## 6. Para el desarrollador

**Archivos**

| Archivo | Qué hace |
|---|---|
| `backend/src/sistema/licencias/licencia.service.ts` | Estado (prueba / vencida / activada), activación en línea y manual, `licencia.json` |
| `backend/src/core/guards/licencia.guard.ts` | Guard global: con la prueba terminada responde **402** (`codigo: LICENCIA_VENCIDA`) |
| `backend/src/sistema/licencias/licencia.decorators.ts` | `@SinLicencia()`: rutas que funcionan aunque terminó la prueba |
| `backend/src/sistema/licencias/equipo.ts` | Código de equipo (UUID de la placa con PowerShell/wmic; MachineGuid si la placa no tiene UUID propio) |
| `backend/src/sistema/licencias/clave-publica.ts` | Clave pública, URL del servicio, `SISTEMA = 'farmacia'`, `DIAS_PRUEBA = 30` |
| `frontend/src/features/licencia/` | Barra de prueba, ventana "Activar sistema", pantalla de bloqueo, tarjeta en Configuración |
| `frontend/src/features/licencia/contacto.ts` | Número de WhatsApp de Bitsys para el plan B |

**Rutas del backend**: `GET /api/licencia` · `POST /api/licencia/activar` `{ serial }` · `POST /api/licencia/activar-manual` `{ codigo }`.

**Rutas que siguen funcionando con la prueba terminada**: todas las `@Publico()` (login, salud, marca, logo)
y las `@SinLicencia()`: `auth/*`, `licencia/*`, `respaldos/*` y `GET /configuracion`.
Si agregas una ruta que deba funcionar sin licencia, márcala con `@SinLicencia()`.

**Probar en desarrollo** (el archivo es `backend/licencia.json`, no se sube a git):

- Ver la pantalla de prueba terminada: detén el backend, en `backend/licencia.json` pon
  `"pruebaDesde": "2026-01-01T00:00:00.000Z"` y quita `"certificado"`, y vuelve a levantar.
  (Si los usuarios de tu base tienen más de 30 días, ya aparece así.)
- Volver a empezar la prueba: borra `backend/licencia.json` **y** usa una base nueva (la prueba también
  cuenta desde el primer usuario).
- Activar de nuevo la misma PC con el mismo serial: no hace falta liberar (la misma PC no ocupa otro lugar).
  Para activar **otra** PC, libera la anterior en el panel.

**Pruebas automáticas**: `test/licencia.e2e-spec.ts` (prueba, bloqueo, rechazos, activación con un servidor
de licencias simulado). Variables solo para pruebas: `LICENCIA_ARCHIVO`, `LICENCIA_EQUIPO`,
`LICENCIA_CLAVE_PUBLICA`, `LICENCIAS_URL`. En producción no se usan: la URL y la clave pública están en el código.

**Si cambias las claves del servicio** (no debería pasar): reemplaza la clave pública en
`clave-publica.ts` y genera una versión nueva. Los certificados emitidos con la clave anterior dejarían de
valer en esa versión, así que **no lo hagas** salvo que la clave privada se haya filtrado.
