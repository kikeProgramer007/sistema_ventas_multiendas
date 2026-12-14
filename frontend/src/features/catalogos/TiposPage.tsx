import { z } from 'zod';
import { tiposApi } from './api';
import { CatalogoPage, type ConfigCatalogo } from './CatalogoPage';
import { catalogosKeys } from './hooks';
import type { Tipo, TipoPayload } from './types';
import { esRepuestos } from '@/features/tienda/perfil';

const config: ConfigCatalogo<Tipo, TipoPayload> = {
  singular: 'tipo',
  plural: 'Tipos',
  icono: 'tags',
  permiso: 'tipos',
  queryKey: catalogosKeys.tipos,
  api: tiposApi,
  schema: z.object({ nombre: z.string().trim().min(1, 'Ingresa el nombre').max(50, 'Máximo 50 caracteres') }),
  vacio: { nombre: '' },
  aFormulario: (t) => ({ nombre: t.nombre }),
  campos: [{ nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: Analgésicos', maxLength: 50 }],
  columnas: [{ titulo: 'Nombre', orden: 'nombre', valorOrden: (t) => t.nombre, celda: (t) => t.nombre }],
  textoBuscable: (t) => t.nombre,
  exportar: 'tipos',
};

export function TiposPage() {
  return (
    <CatalogoPage
      config={{
        ...config,
        campos: [{ ...config.campos[0], placeholder: esRepuestos() ? 'Ej: Filtros' : 'Ej: Analgésicos' }],
      }}
    />
  );
}
