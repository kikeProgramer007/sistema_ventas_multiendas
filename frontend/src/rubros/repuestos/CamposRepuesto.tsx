import type { UseFormRegister } from 'react-hook-form';
import type { ProductoForm } from '@/features/productos/schema';
import { Campo } from '@/shared/components/Campo';
import { perfil } from '@/features/tienda/perfil';
import { Compatibilidades } from './Compatibilidades';
import { CodigosEquivalentes } from './CodigosEquivalentes';

export function CamposRepuesto({ register }: { register: UseFormRegister<ProductoForm> }) {
  return (
    <div className="row">
      {(
        [
          ['marca', 'Marca'],
          ['parte', 'Número de parte'],
          ['oem', 'Código OEM'],
          ['ubicacion', 'Estante / ubicación'],
          ['procedencia', 'Procedencia'],
        ] as const
      ).map(([key, label]) => (
        <div key={key} className="col-sm-6">
          <Campo id={`repuesto-${key}`} etiqueta={label}>
            <input id={`repuesto-${key}`} maxLength={500} className="form-control" {...register(`repuesto.${key}`)} />
          </Campo>
        </div>
      ))}
      {perfil.vehiculos ? <Compatibilidades /> : <input type="hidden" {...register('repuesto.aplicaciones')} />}
      <CodigosEquivalentes register={register} />
    </div>
  );
}
