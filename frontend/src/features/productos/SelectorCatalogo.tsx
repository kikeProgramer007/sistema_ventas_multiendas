import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { laboratoriosApi, presentacionesApi, tiposApi } from '@/features/catalogos/api';
import { catalogosKeys, useLaboratorios, usePresentaciones, useTipos } from '@/features/catalogos/hooks';
import { AltaRapidaModal, type CampoAltaRapida } from '@/shared/components/AltaRapidaModal';
import { SelectBuscador } from '@/shared/components/SelectBuscador';
import { esRepuestos } from '@/features/tienda/perfil';

type Catalogo = 'tipos' | 'presentaciones' | 'laboratorios';

// Qué necesita cada catálogo para el alta rápida.
const CONFIG: Record<Catalogo, { singular: string; permiso: string; campos: CampoAltaRapida[]; placeholder: string }> = {
  tipos: {
    singular: 'tipo',
    permiso: 'tipos',
    placeholder: 'Selecciona el tipo',
    campos: [{ nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: Antigripales', requerido: true }],
  },
  presentaciones: {
    singular: 'presentación',
    permiso: 'presentacion',
    placeholder: 'Selecciona la presentación',
    campos: [
      { nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: Caja x 10 tabletas', requerido: true },
      { nombre: 'nombreCorto', etiqueta: 'Nombre corto', placeholder: 'Ej: CJ x10', maxLength: 20, requerido: true },
    ],
  },
  laboratorios: {
    singular: 'laboratorio',
    permiso: 'laboratorios',
    placeholder: 'Selecciona el laboratorio',
    campos: [
      { nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: IFA', requerido: true },
      { nombre: 'direccion', etiqueta: 'Dirección (opcional)', maxLength: 200 },
    ],
  },
};

function configCatalogo(catalogo: Catalogo) {
  const config = CONFIG[catalogo];
  if (!esRepuestos()) return config;
  if (catalogo === 'tipos') {
    return { ...config, campos: [{ ...config.campos[0], placeholder: 'Ej: Filtros' }] };
  }
  if (catalogo === 'presentaciones') {
    return {
      ...config,
      campos: [
        { ...config.campos[0], placeholder: 'Ej: Pieza' },
        { ...config.campos[1], placeholder: 'Ej: Pza' },
      ],
    };
  }
  return config;
}

interface Props {
  catalogo: Catalogo;
  id: string;
  /** id como texto (así lo maneja el formulario); '' = sin elegir. */
  valor: string;
  onCambiar: (valor: string) => void;
  invalido?: boolean;
}

// Tipo / presentación / laboratorio del producto: select con buscador y "+" para crear uno
// sin salir del formulario (si el usuario tiene permiso sobre ese catálogo).
export function SelectorCatalogo({ catalogo, id, valor, onCambiar, invalido }: Props) {
  const tipos = useTipos();
  const presentaciones = usePresentaciones();
  const laboratorios = useLaboratorios();
  const { puede } = useAuth();
  const queryClient = useQueryClient();
  const [nuevo, setNuevo] = useState<string | null>(null);
  const consulta = { tipos, presentaciones, laboratorios }[catalogo];
  const config = configCatalogo(catalogo);

  const opciones = consulta.data?.map((r) => ({
    id: r.id,
    texto: r.nombre,
    detalle: 'nombreCorto' in r ? String(r.nombreCorto) : undefined,
  }));

  const guardar = (d: Record<string, string>) => {
    if (catalogo === 'tipos') return tiposApi.crear({ nombre: d.nombre });
    if (catalogo === 'presentaciones') return presentacionesApi.crear({ nombre: d.nombre, nombreCorto: d.nombreCorto });
    return laboratoriosApi.crear({ nombre: d.nombre, direccion: d.direccion ?? '' });
  };

  return (
    <>
      <SelectBuscador
        id={id}
        valor={valor ? Number(valor) : null}
        onCambiar={(v) => onCambiar(v === null ? '' : String(v))}
        opciones={opciones}
        cargando={consulta.isLoading}
        placeholder={config.placeholder}
        invalido={invalido}
        onAgregar={puede(config.permiso) ? (texto) => setNuevo(texto) : undefined}
        textoAgregar={`Nuevo ${config.singular}`}
      />
      {nuevo !== null && (
        <AltaRapidaModal<{ id: number }>
          titulo={`Nuevo ${config.singular}`}
          campos={config.campos}
          inicial={{ nombre: nuevo }}
          guardar={guardar}
          onCreado={(r) => {
            void queryClient.invalidateQueries({ queryKey: catalogosKeys[catalogo] });
            onCambiar(String(r.id));
          }}
          onCerrar={() => setNuevo(null)}
        />
      )}
    </>
  );
}
