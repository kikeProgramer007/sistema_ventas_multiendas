import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Campo } from '@/shared/components/Campo';
import { Modal } from '@/shared/components/Modal';
import { BotonesModal } from '@/shared/components/BotonesModal';
import { http } from '@/shared/api/http';
import { notificar } from '@/shared/utils/notificar';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import type { Version } from './vehiculos';

const FORM_ID = 'form-vehiculo';
const nombre = (mensaje: string) =>
  z
    .string()
    .trim()
    .min(1, mensaje)
    .max(80, 'Máximo 80 caracteres')
    .regex(/^[^,]+$/, 'No uses comas');
const anio = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d{4}$/.test(v) && Number(v) >= 1900 && Number(v) <= 2100), 'Ingresa un año entre 1900 y 2100');

const schema = z
  .object({
    marca: nombre('Ingresa la marca'),
    modelo: nombre('Ingresa el modelo'),
    motor: z.string().trim().max(80, 'Máximo 80 caracteres').regex(/^[^,]*$/, 'No uses comas'),
    desde: anio,
    hasta: anio,
  })
  .refine((d) => !d.desde || !d.hasta || Number(d.desde) <= Number(d.hasta), {
    path: ['hasta'],
    message: 'El año inicial debe ser menor o igual al final',
  });

type VehiculoForm = z.infer<typeof schema>;
const CAMPOS = ['marca', 'modelo', 'motor', 'desde', 'hasta'] as const;

function aFormulario(version: Version): VehiculoForm {
  return {
    marca: version.modelo?.marca.nombre ?? '',
    modelo: version.modelo?.nombre ?? '',
    motor: version.motor ?? '',
    desde: version.desde ? String(version.desde) : '',
    hasta: version.hasta ? String(version.hasta) : '',
  };
}

const vacio: VehiculoForm = { marca: '', modelo: '', motor: '', desde: '', hasta: '' };

interface Props {
  version: Version | null;
  /** Datos con los que se abre una versión nueva (ej. lo que se escribió en el buscador). */
  inicial?: Partial<VehiculoForm>;
  onCerrar: () => void;
  /** Recibe la etiqueta con la que quedó guardada la versión. */
  onGuardado: (version: { etiqueta: string }) => Promise<unknown>;
}

export function VehiculoModal({ version, inicial, onCerrar, onGuardado }: Props) {
  const editando = version !== null;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VehiculoForm>({
    resolver: zodResolver(schema),
    defaultValues: version ? aFormulario(version) : { ...vacio, ...inicial },
  });

  const enviar = handleSubmit(async (datos) => {
    try {
      const guardada = await http<{ etiqueta: string }>('/vehiculos', {
        method: 'POST',
        body: {
          etiqueta: version?.etiqueta,
          marca: datos.marca,
          modelo: datos.modelo,
          motor: datos.motor,
          desde: datos.desde ? Number(datos.desde) : null,
          hasta: datos.hasta ? Number(datos.hasta) : null,
        },
      });
      await onGuardado(guardada);
      notificar.exito(editando ? 'Versión actualizada' : 'Versión registrada');
      onCerrar();
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, CAMPOS) ? 'Revisa los campos marcados' : error);
    }
  });

  return (
    <Modal
      abierto
      icono={editando ? 'pencil' : 'truck'}
      titulo={editando ? 'Editar versión' : 'Nueva versión'}
      ocupado={isSubmitting}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={isSubmitting} onCancelar={onCerrar} textoGuardar={editando ? 'Guardar cambios' : 'Registrar'} />}
    >
      {/* Puede abrirse sobre el formulario del producto: el envío no debe llegar a ese formulario. */}
      <form
        id={FORM_ID}
        onSubmit={(e) => {
          e.stopPropagation();
          void enviar(e);
        }}
        noValidate
        autoComplete="off"
      >
        <div className="row">
          <div className="col-sm-6">
            <Campo id="vehiculo-marca" etiqueta="Marca" error={errors.marca?.message}>
              <input id="vehiculo-marca" className="form-control" placeholder="Ej: Volvo" {...register('marca')} />
            </Campo>
          </div>
          <div className="col-sm-6">
            <Campo id="vehiculo-modelo" etiqueta="Modelo" error={errors.modelo?.message}>
              <input id="vehiculo-modelo" className="form-control" placeholder="Ej: FH" {...register('modelo')} />
            </Campo>
          </div>
        </div>
        <Campo id="vehiculo-motor" etiqueta="Motor (opcional)" error={errors.motor?.message}>
          <input id="vehiculo-motor" className="form-control" placeholder="Ej: D13" {...register('motor')} />
        </Campo>
        <div className="row">
          <div className="col-sm-6">
            <Campo id="vehiculo-desde" etiqueta="Año desde (opcional)" error={errors.desde?.message}>
              <input id="vehiculo-desde" className="form-control" inputMode="numeric" placeholder="Ej: 2018" {...register('desde')} />
            </Campo>
          </div>
          <div className="col-sm-6">
            <Campo id="vehiculo-hasta" etiqueta="Año hasta (opcional)" error={errors.hasta?.message}>
              <input id="vehiculo-hasta" className="form-control" inputMode="numeric" placeholder="Ej: 2022" {...register('hasta')} />
            </Campo>
          </div>
        </div>
      </form>
    </Modal>
  );
}
