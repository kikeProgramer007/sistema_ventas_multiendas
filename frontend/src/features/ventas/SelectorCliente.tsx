import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { SelectBuscador } from '@/shared/components/SelectBuscador';
import { AltaRapidaModal } from '@/shared/components/AltaRapidaModal';
import { ventasApi } from './api';
import { useBuscarClientesVenta, type OrigenBusqueda } from './hooks';
import type { ClienteVenta } from './types';

interface Props {
  cliente: ClienteVenta;
  onCambiar: (cliente: ClienteVenta) => void;
  /** Caja (por defecto) o cotizaciones: mismo selector, cada uno con su permiso. */
  origen?: OrigenBusqueda;
}

// Cliente de la venta: select con buscador (nombre o teléfono, búsqueda en el servidor)
// y botón para registrar uno nuevo sin salir de la caja. Por defecto "Público general".
export function SelectorCliente({ cliente, onCambiar, origen = 'ventas' }: Props) {
  const { puede } = useAuth();
  const [texto, setTexto] = useState('');
  const [nuevo, setNuevo] = useState<string | null>(null);
  const q = useDebounce(texto.trim(), 250);
  const { data: clientes = [], isFetching } = useBuscarClientesVenta(q, true, origen);

  return (
    <>
      <SelectBuscador
        id="cliente-venta"
        valor={cliente.id}
        textoSeleccionado={cliente.nombre}
        onCambiar={(_, opcion) => {
          const elegido = clientes.find((c) => c.id === opcion?.id);
          if (elegido) onCambiar(elegido);
        }}
        opciones={clientes.map((c) => ({ id: c.id, texto: c.nombre, detalle: c.telefono || undefined }))}
        onBuscar={setTexto}
        cargando={isFetching}
        placeholder="Selecciona un cliente"
        onAgregar={puede('nueva_venta') ? (t) => setNuevo(t) : undefined}
        textoAgregar="Nuevo cliente"
      />
      {nuevo !== null && (
        <AltaRapidaModal<ClienteVenta>
          titulo="Nuevo cliente"
          icono="user-plus"
          campos={[
            { nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: Enrique Mamani', requerido: true },
            { nombre: 'telefono', etiqueta: 'Teléfono (opcional)', maxLength: 20, inputMode: 'tel' },
          ]}
          inicial={/^[\d\s+()-]+$/.test(nuevo) ? { telefono: nuevo } : { nombre: nuevo }}
          guardar={(d) => ventasApi.crearCliente({ nombre: d.nombre, telefono: d.telefono })}
          onCreado={onCambiar}
          onCerrar={() => setNuevo(null)}
        />
      )}
    </>
  );
}
