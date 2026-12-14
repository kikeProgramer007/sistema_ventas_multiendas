import { z } from 'zod';
import { http } from '@/shared/api/http';
import { CatalogoPage, type ConfigCatalogo } from '@/features/catalogos/CatalogoPage';
import type { ApiCatalogo } from '@/features/catalogos/api';
import { serviciosKeys, type Servicio, type ServicioPayload } from './api';
import { ICONOS_SERVICIO, ICONO_PREDETERMINADO } from './iconos';
import { esRepuestos } from '@/features/tienda/perfil';

const VALORES_ICONOS = ICONOS_SERVICIO.map((i) => i.valor) as [string, ...string[]];

const serviciosApi: ApiCatalogo<Servicio, ServicioPayload> = {
  listar: () => http<Servicio[]>('/servicios'),
  crear: (datos) => http<Servicio>('/servicios', { method: 'POST', body: datos }),
  editar: (id, datos) => http<Servicio>(`/servicios/${id}`, { method: 'PATCH', body: datos }),
  desactivar: (id) => http<{ ok: boolean }>(`/servicios/${id}`, { method: 'DELETE' }),
};

// Servicios que se cobran en caja (consulta, inyectable, curación...). El precio es sugerido:
// en la venta se puede cambiar. Precio 0 = se escribe al cobrar.
const config: ConfigCatalogo<Servicio, ServicioPayload> = {
  singular: 'servicio',
  plural: 'Servicios',
  icono: 'stethoscope',
  permiso: 'servicios',
  queryKey: serviciosKeys.todos,
  api: serviciosApi,
  schema: z.object({
    nombre: z.string().trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
    precio: z.string().trim().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Precio no válido (0 si se define al cobrar)'),
    icono: z.enum(VALORES_ICONOS, { error: 'Elige un ícono' }),
  }),
  vacio: { nombre: '', precio: '', icono: ICONO_PREDETERMINADO },
  aFormulario: (s) => ({ nombre: s.nombre, precio: s.precio, icono: s.icono }),
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', placeholder: esRepuestos() ? 'Ej: Cambio de aceite' : 'Ej: Nebulización', maxLength: 100 },
    { nombre: 'precio', etiqueta: 'Precio sugerido (0 = se define al cobrar)', placeholder: '0.00', maxLength: 11, prefijo: 'Bs', inputMode: 'decimal' },
    { nombre: 'icono', etiqueta: 'Ícono (se ve en la caja)', placeholder: '', maxLength: 30, iconos: ICONOS_SERVICIO },
  ],
  columnas: [
    {
      titulo: 'Servicio',
      orden: 'nombre',
      valorOrden: (s) => s.nombre,
      celda: (s) => (
        <span className="servicio-con-icono">
          <span className="servicio-icono"><i className={`ace-icon fa fa-${s.icono}`} aria-hidden="true" /></span>
          {s.nombre}
        </span>
      ),
    },
    {
      titulo: 'Precio sugerido (Bs)',
      className: 'text-right',
      orden: 'precio',
      valorOrden: (s) => s.precioCentavos,
      celda: (s) => (s.precioCentavos > 0 ? s.precio : <span className="text-muted">Al cobrar</span>),
    },
  ],
  textoBuscable: (s) => s.nombre,
  conteoProductos: false,
  exportar: 'servicios',
};

export function ServiciosPage() {
  return <CatalogoPage config={config} />;
}
