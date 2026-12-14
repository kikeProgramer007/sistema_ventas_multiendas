# Backend - Sistema de Farmacia v2

NestJS 12 + Prisma 7 + SQLite (better-sqlite3) + Socket.IO.

## Desarrollo

```bash
npm install
npm run start:dev
```

- API: http://localhost:3000/api
- Documentación (Swagger): http://localhost:3000/docs
- Estado del sistema: http://localhost:3000/api/salud

## Base de datos

Cuando cambia `prisma/schema.prisma`:

```bash
npx prisma migrate dev --name descripcion_del_cambio
npx prisma generate        # Prisma 7 ya no lo hace solo al migrar
npx prisma db seed         # permisos nuevos, sin tocar los datos
```

## Tests

```bash
npm test                   # unitarios (src/**/*.spec.ts)
npm run test:e2e           # integración (test/*.e2e-spec.ts)
```

Los tests de integración levantan la API real contra una base SQLite
temporal creada con las migraciones de `prisma/migrations`; no tocan
`farmacia.db`. Cubren:

- **Ventas:** descuento de stock, total con el precio de la base, ventas
  simultáneas sobre las últimas unidades, productos vencidos, descuentos e
  importe recibido, y anulación (devolución de stock, doble anulación,
  exclusión de reportes).
- **Permisos:** rutas públicas, token inválido, qué puede y qué no un cajero,
  permiso de anular, cambios de permisos y desactivación con efecto inmediato,
  y bloqueo del login tras 5 intentos fallidos.

## Estructura

Un módulo por área en `src/` (auth, productos, ventas, reportes, …). Cada
módulo tiene su `controller` (rutas y permisos), `service` (reglas de negocio)
y `schemas` (validación con zod). Lo compartido está en `src/common/`.
