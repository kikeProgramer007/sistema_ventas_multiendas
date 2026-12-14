import { z } from 'zod';
import { http } from '@/shared/api/http';
import { CatalogoPage, type ConfigCatalogo } from '@/features/catalogos/CatalogoPage';
import type { ApiCatalogo } from '@/features/catalogos/api';
import { ingresosApi, ingresosKeys, type CategoriaIngreso } from './api';
import { esRepuestos } from '@/features/tienda/perfil';

type Payload = { nombre: string };

const api: ApiCatalogo<CategoriaIngreso, Payload> = {
  listar: ingresosApi.categorias,
  crear: ingresosApi.crearCategoria,
  editar: (id, datos) => http<CategoriaIngreso>(`/categorias-ingreso/${id}`, { method: 'PATCH', body: datos }),
  desactivar: (id) => http<{ ok: boolean }>(`/categorias-ingreso/${id}`, { method: 'DELETE' }),
};

// Categorías para clasificar los otros ingresos (Reposición de cambio, Aporte del propietario...).
const config: ConfigCatalogo<CategoriaIngreso, Payload> = {
  singular: 'categoría',
  plural: 'Categorías de ingreso',
  icono: 'folder-open-o',
  permiso: 'ingresos',
  queryKey: ingresosKeys.categorias,
  api,
  schema: z.object({ nombre: z.string().trim().min(1, 'Ingresa el nombre').max(80, 'Máximo 80 caracteres') }),
  vacio: { nombre: '' },
  aFormulario: (c) => ({ nombre: c.nombre }),
  campos: [{ nombre: 'nombre', etiqueta: 'Nombre', placeholder: esRepuestos() ? 'Ej: Alquiler del local' : 'Ej: Alquiler de vitrina', maxLength: 80 }],
  columnas: [
    { titulo: 'Categoría', orden: 'nombre', valorOrden: (c) => c.nombre, celda: (c) => c.nombre },
    { titulo: 'Ingresos', className: 'text-center', orden: 'ingresos', valorOrden: (c) => c.ingresos ?? 0, celda: (c) => <span className={`badge ${c.ingresos ? 'badge-info' : 'badge-grey'}`}>{c.ingresos ?? 0}</span> },
  ],
  textoBuscable: (c) => c.nombre,
  conteoProductos: false,
  exportar: 'categorias-ingreso',
};

export function CategoriasIngresoPage() {
  return <CatalogoPage config={config} />;
}
