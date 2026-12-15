import type { UseFormRegister } from 'react-hook-form';
import type { ProductoForm } from '@/features/productos/schema';
import { Campo } from '@/shared/components/Campo';
import { perfil } from '@/features/tienda/perfil';
import { Compatibilidades } from './Compatibilidades';
import { CodigosEquivalentes } from './CodigosEquivalentes';

// Campos cortos de la ficha del repuesto, de a dos por fila. "parte" es el código de producto (ej. FJK-Q1).
const CAMPOS = [
  { key: 'parte', label: 'Código de producto', placeholder: 'Ej. FJK-Q1', max: 500 },
  { key: 'marca', label: 'Marca', placeholder: 'Ej. Fras-le', max: 500 },
  { key: 'oem', label: 'Código OEM', placeholder: 'Código del fabricante original', max: 500 },
  { key: 'medidas', label: 'Medidas internas (opcional)', placeholder: 'Ej. DIAMETRO 127 MM.', max: 200 },
  { key: 'ubicacion', label: 'Estante / ubicación', placeholder: 'Ej. Estante A2', max: 500 },
  { key: 'procedencia', label: 'Procedencia', placeholder: 'Ej. Brasil', max: 500 },
] as const;

export function CamposRepuesto({ register }: { register: UseFormRegister<ProductoForm> }) {
  return (
    <div className="row">
      {CAMPOS.map(({ key, label, placeholder, max }) => (
        <div key={key} className="col-sm-6">
          <Campo id={`repuesto-${key}`} etiqueta={label}>
            <input id={`repuesto-${key}`} maxLength={max} placeholder={placeholder} className="form-control" {...register(`repuesto.${key}`)} />
          </Campo>
        </div>
      ))}
      <CodigosEquivalentes register={register} />
      {perfil.vehiculos ? <Compatibilidades /> : <input type="hidden" {...register('repuesto.aplicaciones')} />}
      <div className="col-xs-12">
        <Campo id="repuesto-articulo" etiqueta="Descripción del artículo">
          <textarea
            id="repuesto-articulo"
            rows={3}
            maxLength={2000}
            className="form-control"
            placeholder="Descripción completa de la pieza: material, posición, características…"
            {...register('repuesto.articulo')}
          />
        </Campo>
      </div>
    </div>
  );
}
