import { useFormContext } from 'react-hook-form';
import type { ProductoForm } from '@/features/productos/schema';
import { Campo } from '@/shared/components/Campo';
import { useVehiculos } from './vehiculos';

export function Compatibilidades() {
  const { register, watch, setValue } = useFormContext<ProductoForm>();
  const lista = useVehiculos();
  const actual = watch('repuesto.aplicaciones') ?? '';
  const seleccion = actual
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  return (
    <div className="col-sm-6">
      <Campo id="repuesto-aplicaciones" etiqueta="Vehículos compatibles">
        <input
          id="repuesto-aplicaciones"
          className="form-control"
          maxLength={500}
          placeholder="Referencias separadas por coma"
          {...register('repuesto.aplicaciones')}
        />
      </Campo>
      <Campo id="repuesto-agregar-vehiculo" etiqueta="Agregar del catálogo">
        <select
          id="repuesto-agregar-vehiculo"
          className="form-control"
          value=""
          onChange={(e) => setValue('repuesto.aplicaciones', [...seleccion, e.target.value].join(', '), { shouldDirty: true })}
        >
          <option value="">Elige una versión</option>
          {lista.data?.map((v) => (
            <option
              disabled={seleccion.includes(v.etiqueta) || actual.length + v.etiqueta.length + 2 > 500}
              key={v.etiqueta}
              value={v.etiqueta}
            >
              {v.etiqueta}
            </option>
          ))}
        </select>
      </Campo>
    </div>
  );
}
