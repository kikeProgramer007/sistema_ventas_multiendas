/**
 * Permisos del sistema. Es la única lista: la usan el seed (para crearlos en
 * la base) y los tests. Para agregar uno nuevo: súmalo aquí, úsalo con
 * @RequierePermiso('clave') y corre `npx prisma db seed`.
 */
export const PERMISOS = [
  { clave: 'configuracion', nombre: 'Configuración' },
  { clave: 'usuarios', nombre: 'Usuarios' },
  { clave: 'clientes', nombre: 'Clientes' },
  { clave: 'productos', nombre: 'Productos' },
  { clave: 'ventas', nombre: 'Historial de ventas y reportes' },
  { clave: 'nueva_venta', nombre: 'Nueva venta' },
  { clave: 'anular_ventas', nombre: 'Anular ventas' },
  { clave: 'arqueo', nombre: 'Arqueo de caja y ganancias' },
  { clave: 'compras', nombre: 'Compras (ingreso de mercadería)' },
  { clave: 'gastos', nombre: 'Gastos' },
  { clave: 'ingresos', nombre: 'Otros ingresos' },
  { clave: 'cotizaciones', nombre: 'Cotizaciones' },
  { clave: 'servicios', nombre: 'Servicios' },
  { clave: 'tipos', nombre: 'Tipos' },
  { clave: 'presentacion', nombre: 'Presentación' },
  { clave: 'laboratorios', nombre: 'Laboratorios' },
] as const;

export type ClavePermiso = (typeof PERMISOS)[number]['clave'];
