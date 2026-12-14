import { z } from 'zod';
import { CatalogoPage, type ConfigCatalogo } from '@/features/catalogos/CatalogoPage';
import { proveedoresApi, proveedoresKeys, type Proveedor, type ProveedorPayload } from './api';
import { esRepuestos } from '@/features/tienda/perfil';

const config: ConfigCatalogo<Proveedor, ProveedorPayload> = {
  singular: 'proveedor',
  plural: 'Proveedores',
  icono: 'building-o',
  permiso: 'compras',
  queryKey: proveedoresKeys.todos,
  api: proveedoresApi,
  schema: z.object({
    nombre: z.string().trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
    nit: z.string().trim().max(20, 'Máximo 20 caracteres'),
    telefono: z.string().trim().max(30, 'Máximo 30 caracteres').regex(/^[0-9+\-\s()]*$/, 'Solo números, espacios y + - ( )'),
    direccion: z.string().trim().max(200, 'Máximo 200 caracteres'),
  }),
  vacio: { nombre: '', nit: '', telefono: '', direccion: '' },
  aFormulario: (p) => ({ nombre: p.nombre, nit: p.nit, telefono: p.telefono, direccion: p.direccion }),
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: Droguería Inti', maxLength: 100 },
    { nombre: 'nit', etiqueta: 'NIT (opcional)', placeholder: 'Ej: 1020304025', maxLength: 20, inputMode: 'numeric' },
    { nombre: 'telefono', etiqueta: 'Teléfono (opcional)', placeholder: 'Ej: 77712345', maxLength: 30 },
    { nombre: 'direccion', etiqueta: 'Dirección (opcional)', placeholder: 'Ej: Av. Busch 1234', maxLength: 200 },
  ],
  columnas: [
    { titulo: 'Proveedor', orden: 'nombre', valorOrden: (p) => p.nombre, celda: (p) => p.nombre },
    { titulo: 'NIT', ocultarEnMovil: true, orden: 'nit', valorOrden: (p) => p.nit, celda: (p) => p.nit || <span className="text-muted">—</span> },
    { titulo: 'Teléfono', orden: 'telefono', valorOrden: (p) => p.telefono, celda: (p) => p.telefono || <span className="text-muted">—</span> },
    { titulo: 'Compras', className: 'text-center', orden: 'compras', valorOrden: (p) => p.compras, celda: (p) => <span className="badge badge-grey">{p.compras}</span> },
  ],
  textoBuscable: (p) => `${p.nombre} ${p.nit} ${p.telefono}`,
  conteoProductos: false,
  exportar: 'proveedores',
};

export function ProveedoresPage() {
  return (
    <CatalogoPage
      config={{
        ...config,
        campos: config.campos.map((campo) =>
          campo.nombre === 'nombre' ? { ...campo, placeholder: esRepuestos() ? 'Ej: Importadora Andina' : 'Ej: Droguería Inti' } : campo,
        ),
      }}
    />
  );
}
