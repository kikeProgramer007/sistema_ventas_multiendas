// Menú lateral: una sola fuente para el sidebar, el título de cada página y sus permisos.
// El orden de esta lista es el orden del menú.
export type GrupoMenu = 'General' | 'Caja' | 'Ventas' | 'Inventario' | 'Reportes' | 'Configuración';

export interface SeccionMenu {
  ruta: string;
  titulo: string;
  /** Línea bajo el título de la página (vacía = solo el título). */
  descripcion: string;
  icono: string; // nombre de Font Awesome 4 (sin "fa-")
  grupo: GrupoMenu;
  permiso?: string; // sin permiso = visible para cualquier usuario con sesión
  disponible: boolean; // false = todavía no migrada al sistema nuevo
  /** true = tiene ruta y título, pero no aparece en el menú (ej: "Notificaciones"). */
  oculta?: boolean;
  /** true = la página no muestra la barra de título y migas (ej: Nueva venta lleva su título en la tarjeta). */
  sinEncabezado?: boolean;
  /** Va dentro de un submenú desplegable (ej: "Catálogos"). */
  submenu?: { titulo: string; icono: string };
}

const CATALOGOS = { titulo: 'Catálogos', icono: 'list' };

import {perfil,esRepuestos} from '@/features/tienda/perfil';
const secciones: SeccionMenu[] = [
  { ruta: '/', titulo: 'Inicio', descripcion: 'Resumen de tu tienda', icono: 'tachometer', grupo: 'General', disponible: true },
  { ruta: '/notificaciones', titulo: 'Notificaciones', descripcion: 'Avisos del sistema y recordatorios', icono: 'bell', grupo: 'General', disponible: true, oculta: true },

  // Lo del día a día en el mostrador
  { ruta: '/ventas/nueva', titulo: 'Nueva venta', descripcion: 'Registra una venta', icono: 'shopping-cart', grupo: 'Caja', permiso: 'nueva_venta', disponible: true, sinEncabezado: true },
  { ruta: '/caja/arqueo', titulo: 'Arqueo de caja', descripcion: 'Ventas, ganancia, gastos y efectivo del día', icono: 'calculator', grupo: 'Caja', permiso: 'arqueo', disponible: true },
  { ruta: '/ingresos', titulo: 'Otros ingresos', descripcion: 'Dinero recibido por aportes, cambio y otros cobros fuera de las ventas', icono: 'plus-circle', grupo: 'Caja', permiso: 'ingresos', disponible: true },
  { ruta: '/gastos', titulo: 'Gastos', descripcion: 'Pagos de la tienda por servicios, alquiler y otros gastos', icono: 'credit-card', grupo: 'Caja', permiso: 'gastos', disponible: true },

  { ruta: '/ventas', titulo: 'Historial de ventas', descripcion: 'Ventas registradas', icono: 'history', grupo: 'Ventas', permiso: 'ventas', disponible: true },
  { ruta: '/clientes', titulo: 'Clientes', descripcion: 'Registro de clientes', icono: 'users', grupo: 'Ventas', permiso: 'clientes', disponible: true },
  {ruta:'/cotizaciones',titulo:'Cotizaciones',descripcion:'Presupuestos y conversión a venta',icono:'file-text-o',grupo:'Ventas',permiso:'cotizaciones',disponible:true,sinEncabezado:true},
  { ruta: '/servicios', titulo: 'Servicios', descripcion: 'Catálogo de servicios', icono: 'stethoscope', grupo: 'Ventas', permiso: 'servicios', disponible: true },

  {ruta:'/vehiculos',titulo:'Vehículos',descripcion:'Modelos y repuestos compatibles',icono:'truck',grupo:'Inventario',permiso:'productos',disponible:true},
  { ruta: '/productos', titulo: 'Productos', descripcion: 'Catálogo y existencias', icono: 'medkit', grupo: 'Inventario', permiso: 'productos', disponible: true },
  { ruta: '/compras', titulo: 'Compras', descripcion: 'Ingreso de mercadería', icono: 'truck', grupo: 'Inventario', permiso: 'compras', disponible: true },
  { ruta: '/proveedores', titulo: 'Proveedores', descripcion: 'Distribuidores y proveedores', icono: 'building-o', grupo: 'Inventario', permiso: 'compras', disponible: true },

  { ruta: '/reportes', titulo: 'Reportes', descripcion: 'Ventas, cierres de caja, productos e inventario', icono: 'bar-chart', grupo: 'Reportes', permiso: 'ventas', disponible: true },

  { ruta: '/tipos', titulo: 'Tipos de producto', descripcion: 'Clasificación de productos', icono: 'tags', grupo: 'Configuración', permiso: 'tipos', disponible: true, submenu: CATALOGOS },
  { ruta: '/presentaciones', titulo: 'Presentaciones', descripcion: 'Formas de presentación', icono: 'cube', grupo: 'Configuración', permiso: 'presentacion', disponible: true, submenu: CATALOGOS },
  { ruta: '/laboratorios', titulo: 'Laboratorios', descripcion: 'Laboratorios fabricantes', icono: 'flask', grupo: 'Configuración', permiso: 'laboratorios', disponible: true, submenu: CATALOGOS },
  { ruta: '/categorias-ingreso', titulo: 'Categorías de ingreso', descripcion: 'Clasificación de los otros ingresos', icono: 'folder-open-o', grupo: 'Configuración', permiso: 'ingresos', disponible: true, submenu: CATALOGOS },
  { ruta: '/categorias-gasto', titulo: 'Categorías de gasto', descripcion: 'Clasificación de los gastos', icono: 'folder-open-o', grupo: 'Configuración', permiso: 'gastos', disponible: true, submenu: CATALOGOS },
  { ruta: '/usuarios', titulo: 'Usuarios', descripcion: 'Usuarios y permisos', icono: 'user', grupo: 'Configuración', permiso: 'usuarios', disponible: true },
  { ruta: '/configuracion', titulo: 'Configuración', descripcion: '', icono: 'cog', grupo: 'Configuración', permiso: 'configuracion', disponible: true },
];

export const SECCIONES=secciones.filter(s=>{
 if(s.ruta==='/vehiculos')return perfil.vehiculos;
 if(s.ruta==='/servicios') return perfil.servicios;
 if(s.ruta==='/cotizaciones') return perfil.cotizaciones;
 return !esRepuestos()||s.ruta!=='/laboratorios';
}).map(s=>esRepuestos()&&s.ruta==='/productos'?{...s,titulo:'Repuestos',icono:'cogs'}:s);
export function seccionPorRuta(ruta: string): SeccionMenu | undefined {
  return SECCIONES.find((s) => s.ruta === ruta);
}
