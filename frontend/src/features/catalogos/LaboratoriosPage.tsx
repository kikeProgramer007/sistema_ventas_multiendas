import { z } from 'zod';
import { laboratoriosApi } from './api';
import { CatalogoPage, type ConfigCatalogo } from './CatalogoPage';
import { catalogosKeys } from './hooks';
import type { Laboratorio, LaboratorioPayload } from './types';

const config: ConfigCatalogo<Laboratorio, LaboratorioPayload> = {
  singular: 'laboratorio',
  plural: 'Laboratorios',
  icono: 'flask',
  permiso: 'laboratorios',
  queryKey: catalogosKeys.laboratorios,
  api: laboratoriosApi,
  schema: z.object({
    nombre: z.string().trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
    direccion: z.string().trim().max(200, 'Máximo 200 caracteres'),
  }),
  vacio: { nombre: '', direccion: '' },
  aFormulario: (l) => ({ nombre: l.nombre, direccion: l.direccion }),
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: IFA', maxLength: 100 },
    { nombre: 'direccion', etiqueta: 'Dirección (opcional)', placeholder: 'Ej: Av. Banzer km 6', maxLength: 200 },
  ],
  columnas: [
    { titulo: 'Nombre', orden: 'nombre', valorOrden: (l) => l.nombre, celda: (l) => l.nombre },
    { titulo: 'Dirección', orden: 'direccion', valorOrden: (l) => l.direccion, celda: (l) => l.direccion || <span className="text-muted">—</span> },
  ],
  textoBuscable: (l) => `${l.nombre} ${l.direccion}`,
  exportar: 'laboratorios',
};

export function LaboratoriosPage() {
  return <CatalogoPage config={config} />;
}
