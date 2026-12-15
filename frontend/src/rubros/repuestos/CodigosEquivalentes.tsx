import type { UseFormRegister } from 'react-hook-form';
import type { ProductoForm } from '@/features/productos/schema';
import { Campo } from '@/shared/components/Campo';

export function CodigosEquivalentes({ register }: { register: UseFormRegister<ProductoForm> }) {
  return (
    <div className="col-sm-6">
      <Campo id="repuesto-referencias" etiqueta="Código de referencia (separado por comas)">
        <input
          id="repuesto-referencias"
          maxLength={1000}
          className="form-control"
          placeholder="Ej. A76060, DSC6978, 550247"
          title="Cada código entre comas se guarda y se busca por separado. El guion es parte del código."
          {...register('repuesto.referencias')}
        />
      </Campo>
    </div>
  );
}
