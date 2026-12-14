# Frontend - Sistema de Farmacia v2

React 19 + Vite + TypeScript, con la plantilla **Ace Admin 1.4** del sistema anterior (sin jQuery).

## Desarrollo

```bash
npm install
npm run dev
```

Abre http://localhost:5173. El backend debe estar corriendo en el puerto 3000
(Vite reenvía `/api` al backend, ver `vite.config.ts`).

## Arquitectura

Organizado **por funcionalidad** (feature): todo lo de productos vive en `features/productos/`.

```
src/
├── main.tsx                 Punto de entrada: estilos de Ace + <App />
├── app/                     Arranque de la aplicación
│   ├── App.tsx              Proveedores (React Query, sesión, rutas)
│   ├── router.tsx           Rutas y permisos de cada pantalla
│   └── queryClient.ts       Caché de datos del servidor
├── config/
│   └── navegacion.ts        Menú lateral: rutas, títulos, íconos y permisos
├── layouts/                 Estructura del panel (barra, menú lateral, migas)
├── shared/                  Código reutilizable, sin lógica de negocio
│   ├── api/                 Cliente HTTP (token, errores) y tipos comunes
│   ├── ui/                  Componentes: Widget, Campo, TablaPaginada, Paginacion
│   ├── lib/                 Notificaciones (SweetAlert2) y manejo de errores
│   └── hooks/               Hooks genéricos (useDebounce)
├── features/                Un módulo por sección del sistema
│   ├── auth/                Login, sesión, rutas protegidas
│   ├── catalogos/           Tipos, presentaciones, laboratorios
│   ├── productos/           Pantalla de productos
│   └── inicio/              Inicio y pantallas pendientes
└── styles/                  Ace + farmacia.css (del sistema anterior) + app.css
```

### Capas dentro de cada módulo (ej: `features/productos/`)

| Archivo | Responsabilidad |
|---|---|
| `types.ts` | Forma de los datos que devuelve el backend |
| `api.ts` | Llamadas HTTP (solo eso) |
| `hooks.ts` | Consultas y mutaciones con React Query (caché, recarga automática) |
| `schema.ts` | Validación del formulario con Zod y conversión formulario ↔ API |
| `*Page.tsx` | Pantalla: arma los componentes y maneja el estado de la vista |
| `*Formulario.tsx`, `*Tabla.tsx` | Componentes de la pantalla |

### Agregar un módulo nuevo (ej: clientes)

1. Crea `features/clientes/` con `types.ts`, `api.ts`, `hooks.ts`, `schema.ts` y `ClientesPage.tsx`.
2. Registra la pantalla en `app/router.tsx` (`pantallaPorRuta`).
3. Marca la sección como `disponible: true` en `config/navegacion.ts`.

Reutiliza `TablaPaginada`, `Widget` y `Campo` para que todas las pantallas se vean iguales.
