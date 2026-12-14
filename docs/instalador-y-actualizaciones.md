# Instalador y actualizaciones

## 1. Generar el instalador (.exe)

**Requisitos (una sola vez):** Node 22 e Inno Setup 6 o 7.

1. Cierra el sistema en modo desarrollo (`npm run dev` y `npm run start:dev`, con Ctrl+C).
2. En PowerShell:
   ```powershell
   cd D:\Desarrollo\BITSYS\farmacia
   powershell -ExecutionPolicy Bypass -File instalador\empaquetar.ps1 -Version 2.3.0
   ```
   Agrega `-SinPruebas` si ya corriste las pruebas.
3. Resultado (el código va ofuscado):
   - `instalador\salida\FarmaciaSetup-2.3.0.exe`: el sistema, para la PC principal.
   - `instalador\salida\FarmaciaConnect-2.3.0.exe`: el acceso para las demás PCs. También va **dentro**
     del sistema, así se descarga desde la red (`http://PC:3000/descargas/FarmaciaConnect.exe`) o
     se envía por WhatsApp desde *Compartir acceso*.
4. Guarda una copia de cada `.exe` entregado (ej: `D:\Entregas\Farmacia\2.1.0\`).
   Te sirve para volver atrás si una actualización falla.

## 2. Instalar en la PC del cliente

- Ejecuta `FarmaciaSetup-x.y.z.exe` como administrador en la **PC principal** (acepta los términos).
- Primer ingreso: `admin` / `CambiaEsta123`. Cámbiala enseguida.
- Queda en **prueba 30 días**. Actívalo con el serial: ver [Licencias](licencias.md).
- **Demás PCs**: en el sistema, menú del usuario → **Compartir acceso** → enviar por WhatsApp. En cada PC
  se instala `FarmaciaConnect.exe` (no pide administrador): crea el icono "Farmacia Connect", que busca solo
  la PC principal aunque cambie su IP. También se puede entrar con el navegador a la dirección que muestra
  *Compartir acceso* o `C:\ProgramData\Farmacia\COMO-ENTRAR.txt`.
- Si el puerto 3000 está ocupado por otro programa, el instalador elige otro libre (3080, 3081…).

**Qué muestra el instalador** (lo detecta solo, según lo que ya hay en la PC):

| Caso | Pantallas |
|---|---|
| Instalación nueva | Bienvenida, términos y condiciones, *Instalar*. |
| Versión más nueva encima | *"Se actualizará de 2.2.0 a 2.3.0. Tus datos se conservan…"*, sin términos, botón **Actualizar**. |
| Misma versión | *"Reparar"*: vuelve a configurar servicio, firewall y accesos; no toca los datos. |
| Versión más vieja | Pregunta antes (solo si lo indicó Bitsys; ver sección 4). |

## 3. Sacar una versión nueva (sistema ya en producción)

### En tu PC

1. **Haz los cambios y pruébalos.** Si cambias la base de datos, edita `schema.prisma` y crea una migración:
   ```
   cd backend
   npx prisma migrate dev --name descripcion_del_cambio
   ```
   - Nunca edites ni borres una migración que ya se entregó a un cliente. Cada cambio va en una migración nueva.
   - Prefiere cambios que agregan (tablas o columnas nuevas, con valor por defecto). Evita renombrar o borrar columnas con datos.
2. **Corre las pruebas:** `npm run test:e2e` en `backend`.
3. **(Recomendado) Prueba la actualización con una copia de la base del cliente.** Pídele un respaldo de `C:\ProgramData\Farmacia\respaldos`, cópialo a tu PC y ejecuta:
   ```
   cd backend
   npm run build
   $env:DATABASE_URL="file:C:/ruta/copia-cliente.db"; npm run preparar-base
   ```
   Si aplica las migraciones sin error, la actualización es segura.
4. **Sube la versión:** `2.1.0` → `2.1.1` para correcciones, `2.2.0` para funciones nuevas.
5. **Haz el commit y marca la versión:**
   ```
   git commit -am "v2.1.1: descripción"
   git tag v2.1.1
   git push origin v2-node-react --tags
   ```
6. **Genera el instalador:** `empaquetar.ps1 -Version 2.1.1`.
7. **Publícala para que les llegue el aviso a los clientes** (opcional, pero recomendado):
   en https://apilicencias.bitsys.com.bo/docs → **Authorize** → `POST /api/admin/versiones`:
   - `archivo`: el `FarmaciaSetup-2.1.1.exe`
   - `sistema`: `farmacia` · `version`: `2.1.1`
   - `notas`: qué cambió, en palabras del cliente (se muestran en "Ver novedades")
   - `publicar`: `true` · `obligatoria`: `true` solo si corrige algo grave (el aviso no se puede ocultar)

   La PC maestra consulta a Bitsys a los 15 segundos de arrancar y luego cada 15 minutos.
   Si falla, reintenta tras 1, 2, 4, 8 y después 15 minutos. Tras la primera consulta se
   añaden hasta 30 segundos aleatorios para repartir la carga. Las pantallas reciben
   los cambios por Socket.IO y consultan la PC maestra cada 5 minutos como respaldo.
   El administrador ve
   *"Hay una versión nueva del sistema: 2.1.1 · Ver novedades · Descargar"*, y en
   *Configuración → Licencia* hay un botón **Buscar actualizaciones**.
   Para ocultar una versión publicada por error: `PATCH /api/admin/versiones/{id}` `{ "publicada": false }`.

### En la PC del cliente

1. Avisa que no vendan durante unos minutos.
2. Ejecuta el `.exe` nuevo como administrador, encima del anterior. No hace falta desinstalar. El instalador:
   - detiene el servicio,
   - guarda un respaldo `respaldos\antes-de-actualizar_<fecha>.db`,
   - aplica solo las migraciones nuevas (los datos se conservan),
   - vuelve a iniciar el servicio.
3. Las demás PCs muestran solas *"El sistema se actualizó · Recargar"* (si no, Ctrl+F5).
4. Verifica: ingresa, abre una venta y revisa un reporte.

> No cambies el `AppId` de `instalador\farmacia.iss`: es lo que permite instalar encima de la versión anterior.

## 4. Si la actualización falla (volver atrás)

1. Revisa los registros en `C:\ProgramData\Farmacia\logs`: `instalacion.log` y `farmacia.log`.
2. Para volver a la versión anterior:
   1. Servicios de Windows → "Sistema de Farmacia" → **Detener**.
   2. Copia `respaldos\antes-de-actualizar_<fecha>.db` sobre `C:\ProgramData\Farmacia\farmacia.db`.
   3. Borra `farmacia.db-wal` y `farmacia.db-shm` si existen.
   4. Ejecuta el `.exe` de la **versión anterior**.

## 5. Desinstalar

Configuración → Aplicaciones → "Sistema de Farmacia" → Desinstalar.

- Se quitan el servicio, la regla del firewall, los archivos del programa y los accesos directos.
- Los datos quedan en `C:\ProgramData\Farmacia`. Para dejar la PC limpia, borra esa carpeta a mano.
