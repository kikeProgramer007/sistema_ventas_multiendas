import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createBrowserRouter } from 'react-router';
import { SECCIONES } from '@/config/navegacion';
import { AdminLayout } from '@/app/layouts/AdminLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { RutaProtegida } from '@/features/auth/RutaProtegida';
import { InicioPage } from '@/features/inicio/InicioPage';
import { NoEncontradaPage, PendientePage } from '@/features/inicio/PendientePage';
import { CargandoPagina } from '@/shared/components/Cargando';
// Cada pantalla se descarga recién cuando se abre (carga inicial más liviana).
// lazy() necesita un export por defecto; aquí se adapta el export con nombre.
const pagina = <K extends string>(cargar: () => Promise<Record<K, ComponentType>>, nombre: K) =>
  lazy(() => cargar().then((m) => ({ default: m[nombre] })));

const ProductosPage = pagina(() => import('@/features/productos/ProductosPage'), 'ProductosPage');
const TiposPage = pagina(() => import('@/features/catalogos/TiposPage'), 'TiposPage');
const PresentacionesPage = pagina(() => import('@/features/catalogos/PresentacionesPage'), 'PresentacionesPage');
const LaboratoriosPage = pagina(() => import('@/features/catalogos/LaboratoriosPage'), 'LaboratoriosPage');
const ClientesPage = pagina(() => import('@/features/clientes/ClientesPage'), 'ClientesPage');
const UsuariosPage = pagina(() => import('@/features/usuarios/UsuariosPage'), 'UsuariosPage');
const NuevaVentaPage = pagina(() => import('@/features/ventas/NuevaVentaPage'), 'NuevaVentaPage');
const HistorialVentasPage = pagina(() => import('@/features/ventas/HistorialVentasPage'), 'HistorialVentasPage');
const ReportesPage = pagina(() => import('@/features/reportes/ReportesPage'), 'ReportesPage');
const ConfiguracionPage = pagina(() => import('@/features/configuracion/ConfiguracionPage'), 'ConfiguracionPage');
const ComprasPage = pagina(() => import('@/features/compras/ComprasPage'), 'ComprasPage');
const ServiciosPage = pagina(() => import('@/features/servicios/ServiciosPage'), 'ServiciosPage');
const ProveedoresPage = pagina(() => import('@/features/proveedores/ProveedoresPage'), 'ProveedoresPage');
const ArqueoPage = pagina(() => import('@/features/caja/ArqueoPage'), 'ArqueoPage');
const NotificacionesPage = pagina(() => import('@/features/notificaciones/NotificacionesPage'), 'NotificacionesPage');
const GastosPage = pagina(() => import('@/features/gastos/GastosPage'), 'GastosPage');
const CategoriasGastoPage = pagina(() => import('@/features/gastos/CategoriasGastoPage'), 'CategoriasGastoPage');
const IngresosPage = pagina(() => import('@/features/ingresos/IngresosPage'), 'IngresosPage');
const CategoriasIngresoPage = pagina(() => import('@/features/ingresos/CategoriasIngresoPage'), 'CategoriasIngresoPage');

const VehiculosPage=pagina(()=>import('@/rubros/repuestos/VehiculosPage'),'VehiculosPage');
const CotizacionesPage=pagina(()=>import('@/features/cotizaciones/CotizacionesPage'),'CotizacionesPage');
const cargando = <CargandoPagina />;

const pantallaPorRuta: Record<string, ReactNode> = {
  '/': <InicioPage />,
  '/vehiculos':<VehiculosPage/>,
  '/cotizaciones':<CotizacionesPage/>,
  '/productos': <ProductosPage />,
  '/tipos': <TiposPage />,
  '/presentaciones': <PresentacionesPage />,
  '/laboratorios': <LaboratoriosPage />,
  '/clientes': <ClientesPage />,
  '/usuarios': <UsuariosPage />,
  '/ventas/nueva': <NuevaVentaPage />,
  '/ventas': <HistorialVentasPage />,
  '/reportes': <ReportesPage />,
  '/configuracion': <ConfiguracionPage />,
  '/compras': <ComprasPage />,
  '/servicios': <ServiciosPage />,
  '/proveedores': <ProveedoresPage />,
  '/caja/arqueo': <ArqueoPage />,
  '/notificaciones': <NotificacionesPage />,
  '/gastos': <GastosPage />,
  '/categorias-gasto': <CategoriasGastoPage />,
  '/ingresos': <IngresosPage />,
  '/categorias-ingreso': <CategoriasIngresoPage />,
};

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RutaProtegida>
        <AdminLayout />
      </RutaProtegida>
    ),
    children: [
      // Cada sección del menú es una ruta; las no migradas muestran "en construcción".
      ...SECCIONES.map((s) => ({
        path: s.ruta,
        element: (
          <RutaProtegida permiso={s.permiso}>
            <Suspense fallback={cargando}>{pantallaPorRuta[s.ruta] ?? <PendientePage />}</Suspense>
          </RutaProtegida>
        ),
      })),
      { path: '*', element: <NoEncontradaPage /> },
    ],
  },
]);
