import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SelectBuscador } from '@/shared/components/SelectBuscador';
import { AltaRapidaModal } from '@/shared/components/AltaRapidaModal';
import { proveedoresApi, proveedoresKeys, useProveedores, type Proveedor } from './api';
import { esRepuestos } from '@/features/tienda/perfil';

// Proveedor de una compra: select con buscador + botón para registrar uno nuevo.
export function SelectorProveedor({ id, valor, onCambiar }: { id?: string; valor: number | null; onCambiar: (id: number | null) => void }) {
  const { data, isLoading } = useProveedores();
  const queryClient = useQueryClient();
  const [nuevo, setNuevo] = useState<string | null>(null);

  return (
    <>
      <SelectBuscador
        id={id}
        valor={valor}
        onCambiar={(v) => onCambiar(v)}
        opciones={data?.map((p) => ({ id: p.id, texto: p.nombre, detalle: p.nit ? `NIT ${p.nit}` : p.telefono || undefined }))}
        cargando={isLoading}
        placeholder="Selecciona un proveedor"
        limpiable
        onAgregar={(texto) => setNuevo(texto)}
        textoAgregar="Nuevo proveedor"
        textoVisible
      />
      {nuevo !== null && (
        <AltaRapidaModal<Proveedor>
          titulo="Nuevo proveedor"
          icono="building-o"
          campos={[
            { nombre: 'nombre', etiqueta: 'Nombre', placeholder: esRepuestos() ? 'Ej: Importadora Andina' : 'Ej: Droguería Inti', requerido: true },
            { nombre: 'nit', etiqueta: 'NIT (opcional)', maxLength: 20, inputMode: 'numeric' },
            { nombre: 'telefono', etiqueta: 'Teléfono (opcional)', maxLength: 30, inputMode: 'tel' },
          ]}
          inicial={{ nombre: nuevo }}
          guardar={(d) => proveedoresApi.crear({ nombre: d.nombre, nit: d.nit, telefono: d.telefono, direccion: '' })}
          onCreado={(p) => {
            void queryClient.invalidateQueries({ queryKey: proveedoresKeys.todos });
            onCambiar(p.id);
          }}
          onCerrar={() => setNuevo(null)}
        />
      )}
    </>
  );
}
