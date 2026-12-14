import type { UseFormRegister } from 'react-hook-form';
import type { ProductoForm } from '@/features/productos/schema';
import { Campo } from '@/shared/components/Campo';

export function CodigosEquivalentes({ register }: { register: UseFormRegister<ProductoForm> }) {
  return (
    <div className="col-sm-6">
      <Campo id="repuesto-referencias" etiqueta="Códigos equivalentes (separar con coma)">
        <input id="repuesto-referencias" maxLength={500} className="form-control" {...register('repuesto.referencias')} />
      </Campo>
    </div>
  );
}
