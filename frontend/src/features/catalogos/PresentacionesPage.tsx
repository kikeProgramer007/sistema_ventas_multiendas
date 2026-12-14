import { z } from 'zod';
import { presentacionesApi } from './api';
import { CatalogoPage, type ConfigCatalogo } from './CatalogoPage';
import { catalogosKeys } from './hooks';
import type { Presentacion, PresentacionPayload } from './types';
import { esRepuestos } from '@/features/tienda/perfil';

const config: ConfigCatalogo<Presentacion, PresentacionPayload> = {
  singular: 'presentación',
  plural: 'Presentaciones',
  icono: 'list',
  permiso: 'presentacion',
  queryKey: catalogosKeys.presentaciones,
  api: presentacionesApi,
  schema: z.object({
    nombre: z.string().trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
    nombreCorto: z.string().trim().min(1, 'Ingresa el nombre corto').max(10, 'Máximo 10 caracteres'),
  }),
  vacio: { nombre: '', nombreCorto: '' },
  aFormulario: (p) => ({ nombre: p.nombre, nombreCorto: p.nombreCorto }),
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: Caja x 10 tabletas', maxLength: 100 },
    { nombre: 'nombreCorto', etiqueta: 'Nombre corto', placeholder: 'Ej: CJ10', maxLength: 10 },
  ],
  columnas: [
    { titulo: 'Nombre', orden: 'nombre', valorOrden: (p) => p.nombre, celda: (p) => p.nombre },
    { titulo: 'Nombre corto', orden: 'nombreCorto', valorOrden: (p) => p.nombreCorto, celda: (p) => <span className="label label-lg label-light">{p.nombreCorto}</span> },
  ],
  textoBuscable: (p) => `${p.nombre} ${p.nombreCorto}`,
  exportar: 'presentaciones',
};

export function PresentacionesPage() {
  const repuestos = esRepuestos();
  return (
    <CatalogoPage
      config={{
        ...config,
        campos: [
          { ...config.campos[0], placeholder: repuestos ? 'Ej: Pieza' : 'Ej: Caja x 10 tabletas' },
          { ...config.campos[1], placeholder: repuestos ? 'Ej: Pza' : 'Ej: CJ10' },
        ],
      }}
    />
  );
}
