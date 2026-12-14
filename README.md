# BITSYS Comercial

Una tienda por instalación. En el primer arranque abre localhost en la PC principal, crea tu administrador y selecciona Farmacia o Venta de repuestos. Las bases con usuarios se conservan como Farmacia. Configuración → Tienda permite ajustar los módulos.

Antes de actualizar una base existente, realiza un respaldo. Ejecuta las migraciones y la preparación de la base antes de iniciar la nueva versión.

Ventas, inventario por lotes, compras, servicios, arqueo de caja y reportes, en tiempo real.
Se instala en una PC de la tienda y las demás PCs de la red entran desde el navegador.

| Carpeta | Qué hay |
|---|---|
| `backend/` | API NestJS 12 + Prisma 7 + SQLite + Socket.IO ([README](backend/README.md)) |
| `frontend/` | React 19 + Vite + plantilla Ace Admin ([README](frontend/README.md)) |
| `instalador/` | Instalador para Windows (servicio, firewall, respaldos) — ver `instalador/LEEME.txt` |
| `docs/` | [Instalador y actualizaciones](docs/instalador-y-actualizaciones.md) · [Demo en el VPS](docs/despliegue-vps.md) · [Licencias](docs/licencias.md) |
| `legacy/` | Sistema anterior en PHP/MySQL (referencia) |

## Desarrollo

```bash
cd backend  && npm install && npx prisma generate --config prisma7.config.ts && npx tsx src/sistema/instalacion/preparar-base.ts && npm run start:dev
cd frontend && npm install && npm run dev        # http://localhost:5173
```

Pruebas: `cd backend && npm run test:e2e`

Inventario de demostración (54 medicamentos e insumos con lotes, proveedores, clientes y el
usuario `vendedor` / `Vendedor123`): `cd backend && npm run cargar-demo:dev`. Solo funciona con la
base sin productos; **no se usa en la instalación del cliente**, que empieza vacía.

## Instalador para el cliente (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File instalador\empaquetar.ps1
```

Genera `instalador\salida\BITSYSComercial-<versión>.exe`. El instalador deja el sistema como
servicio de Windows (arranca solo), abre el puerto en el firewall para la red local, crea el
acceso directo y respalda la base todos los días en `C:\ProgramData\Farmacia\respaldos`.

## Licencias

30 días de prueba; luego se activa una sola vez con el serial que se genera en
https://apilicencias.bitsys.com.bo/docs. Todo el detalle (vender, activar, plan B sin internet,
cambio de PC y cómo probarlo en desarrollo) está en [docs/licencias.md](docs/licencias.md).
