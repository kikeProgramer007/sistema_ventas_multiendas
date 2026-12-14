import { z } from 'zod';
import { http } from '@/shared/api/http';
import { CatalogoPage, type ConfigCatalogo } from '@/features/catalogos/CatalogoPage';
import type { ApiCatalogo } from '@/features/catalogos/api';
import { gastosKeys, type CategoriaGasto } from './api';

type Payload = { nombre: string };

const api: ApiCatalogo<CategoriaGasto, Payload> = {
  listar: () => http<CategoriaGasto[]>('/categorias-gasto'),
  crear: (datos) => http<CategoriaGasto>('/categorias-gasto', { method: 'POST', body: datos }),
  editar: (id, datos) => http<CategoriaGasto>(`/categorias-gasto/${id}`, { method: 'PATCH', body: datos }),
  desactivar: (id) => http<{ ok: boolean }>(`/categorias-gasto/${id}`, { method: 'DELETE' }),
};

// Categorías para clasificar los gastos (Servicios básicos, Alquiler, Sueldos...).
const config: ConfigCatalogo<CategoriaGasto, Payload> = {
  singular: 'categoría',
  plural: 'Categorías de gasto',
  icono: 'folder-open-o',
  permiso: 'gastos',
  queryKey: gastosKeys.categorias,
  api,
  schema: z.object({ nombre: z.string().trim().min(1, 'Ingresa el nombre').max(80, 'Máximo 80 caracteres') }),
  vacio: { nombre: '' },
  aFormulario: (c) => ({ nombre: c.nombre }),
  campos: [{ nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: Publicidad', maxLength: 80 }],
  columnas: [
    { titulo: 'Categoría', orden: 'nombre', valorOrden: (c) => c.nombre, celda: (c) => c.nombre },
    { titulo: 'Gastos', className: 'text-center', orden: 'gastos', valorOrden: (c) => c.gastos ?? 0, celda: (c) => <span className={`badge ${c.gastos ? 'badge-info' : 'badge-grey'}`}>{c.gastos ?? 0}</span> },
  ],
  textoBuscable: (c) => c.nombre,
  conteoProductos: false,
  exportar: 'categorias-gasto',
};

export function CategoriasGastoPage() {
  return <CatalogoPage config={config} />;
}
