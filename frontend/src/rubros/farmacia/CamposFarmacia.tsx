import { Controller, type Control, type UseFormRegister, type FieldErrors } from 'react-hook-form';
import type { ProductoForm } from '@/features/productos/schema';
import { Campo } from '@/shared/components/Campo';
import { SelectorCatalogo } from '@/features/productos/SelectorCatalogo';
export function CamposFarmacia({
  register,
  control,
  errors,
}: {
  register: UseFormRegister<ProductoForm>;
  control: Control<ProductoForm>;
  errors: FieldErrors<ProductoForm>;
}) {
  return (
    <div className="row">
      <div className="col-sm-6">
        <Campo id="nombreGenerico" etiqueta="Nombre genérico (opcional)" error={errors.nombreGenerico?.message}>
          <input id="nombreGenerico" className="form-control" placeholder="Ej: Ibuprofeno" {...register('nombreGenerico')} />
        </Campo>
      </div>
      <div className="col-sm-6">
        <Campo id="laboratorioId" etiqueta="Laboratorio" error={errors.laboratorioId?.message}>
          <Controller
            control={control}
            name="laboratorioId"
            render={({ field, fieldState }) => (
              <SelectorCatalogo
                catalogo="laboratorios"
                id="laboratorioId"
                valor={field.value}
                onCambiar={field.onChange}
                invalido={fieldState.invalid}
              />
            )}
          />
        </Campo>
      </div>
    </div>
  );
}
