import { useMemo, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import type { ProductoForm } from '@/features/productos/schema';
import { Campo } from '@/shared/components/Campo';
import { SelectorChips, type OpcionChip } from '@/shared/components/SelectorChips';
import { nombreVersion, useVehiculos } from './vehiculos';
import { VehiculoModal } from './VehiculoModal';

/** Largo máximo de la lista guardada (etiquetas separadas por coma). */
const MAXIMO = 500;

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Vehículos compatibles del repuesto: un solo campo con buscador y etiquetas. Lo que se escribe
// filtra las versiones ("volvo d13"); al final de la lista, "+ Crear versión" la registra sin salir.
export function Compatibilidades() {
  const { control, setValue, register } = useFormContext<ProductoForm>();
  const lista = useVehiculos();
  const actual = useWatch({ control, name: 'repuesto.aplicaciones' }) ?? '';
  const [nueva, setNueva] = useState<string>();
  const seleccion = useMemo(
    () =>
      actual
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
    [actual],
  );
  const opciones = useMemo<OpcionChip[]>(
    () =>
      (lista.data ?? []).map((v) => ({
        valor: v.etiqueta,
        texto: nombreVersion(v),
        busqueda: v.etiqueta,
      })),
    [lista.data],
  );
  const poner = (valores: string[]) =>
    setValue('repuesto.aplicaciones', valores.join(', '), {
      shouldDirty: true,
    });
  const largo = actual.length;

  const [w1 = '', w2 = '', ...resto] = (nueva ?? '').split(/\s+/).filter(Boolean);
  return (
    <>
      <input type="hidden" {...register('repuesto.aplicaciones')} />
      <Campo
        id="repuesto-aplicaciones"
        etiqueta={
          <>
            <i className="ace-icon fa fa-car" aria-hidden="true" /> Vehículos compatibles
          </>
        }
      >
        <SelectorChips
          id="repuesto-aplicaciones"
          opciones={opciones}
          valor={seleccion}
          onCambiar={poner}
          cargando={lista.isLoading}
          placeholder="Busca marca, modelo o motor (ej. volvo d13)"
          bloqueo={(o) => (largo + o.valor.length + 2 > MAXIMO ? 'No entran más vehículos en este producto' : undefined)}
          accion={{
            texto: (
              <>
                <i className="ace-icon fa fa-plus" aria-hidden="true" /> Crear versión
              </>
            ),
            onElegir: setNueva,
          }}
        />
      </Campo>
      {nueva !== undefined && (
        <VehiculoModal
          version={null}
          inicial={{
            marca: capital(w1),
            modelo: w2.toUpperCase(),
            motor: resto.join(' ').toUpperCase(),
          }}
          onCerrar={() => setNueva(undefined)}
          onGuardado={async ({ etiqueta }) => {
            await lista.refetch();
            if (!seleccion.includes(etiqueta)) poner([...seleccion, etiqueta]);
          }}
        />
      )}
    </>
  );
}
