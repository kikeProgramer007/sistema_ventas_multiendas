import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/features/auth/AuthContext';
import { Campo } from '@/shared/components/Campo';
import { Modal } from '@/shared/components/Modal';
import { BotonesModal } from '@/shared/components/BotonesModal';
import { Interruptor } from '@/shared/components/Interruptor';
import { notificar } from '@/shared/utils/notificar';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { useCrearNotificacion } from './hooks';
import { CampoFechaHora } from '@/shared/components/CampoFecha';
import { esRepuestos } from '@/features/tienda/perfil';
import { isoDeFecha } from '@/shared/utils/fechaLocal';

const FORM_ID = 'form-recordatorio';

const schema = z
  .object({
    titulo: z.string().trim().min(1, 'Escribe el título').max(80, 'Máximo 80 caracteres'),
    mensaje: z.string().trim().max(300, 'Máximo 300 caracteres'),
    cuando: z.enum(['ahora', 'programar']),
    fechaAviso: z.string(), // "2026-11-30T09:00" (hora local)
    paraTodos: z.boolean(),
  })
  .refine((d) => d.cuando === 'ahora' || d.fechaAviso !== '', { path: ['fechaAviso'], message: 'Elige la fecha y la hora' })
  .refine((d) => d.cuando === 'ahora' || new Date(d.fechaAviso).getTime() > Date.now(), { path: ['fechaAviso'], message: 'Esa fecha y hora ya pasaron' });
type Formulario = z.infer<typeof schema>;

// En 1 hora, redondeado a la hora (valor inicial del campo de fecha).
function enUnaHora() {
  const f = new Date(Date.now() + 3_600_000);
  f.setMinutes(0, 0, 0);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}T${dos(f.getHours())}:00`;
}

// Registrar un recordatorio (para mí) o un aviso (para todos, solo administración).
export function RecordatorioModal({ onCerrar }: { onCerrar: () => void }) {
  const { puede } = useAuth();
  const puedeAvisarATodos = puede('configuracion');
  const crear = useCrearNotificacion();
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<Formulario>({
    resolver: zodResolver(schema),
    defaultValues: { titulo: '', mensaje: '', cuando: 'ahora', fechaAviso: enUnaHora(), paraTodos: false },
  });
  const cuando = useWatch({ control, name: 'cuando' });
  const paraTodos = useWatch({ control, name: 'paraTodos' });

  const enviar = handleSubmit(async (d) => {
    try {
      const nueva = await crear.mutateAsync({
        titulo: d.titulo,
        mensaje: d.mensaje,
        paraTodos: d.paraTodos,
        fechaAviso: d.cuando === 'programar' ? new Date(d.fechaAviso).toISOString() : null,
      });
      notificar.exito(
        d.cuando === 'programar'
          ? `Programado para el ${new Date(nueva.fechaAviso).toLocaleString('es-BO', { dateStyle: 'medium', timeStyle: 'short' })}`
          : d.paraTodos
            ? 'Aviso enviado a todos los usuarios'
            : 'Recordatorio registrado',
      );
      onCerrar();
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, ['titulo', 'mensaje', 'fechaAviso']) ? 'Revisa los campos marcados' : error);
    }
  });

  return (
    <Modal
      abierto
      tamano="sm"
      icono="bell"
      titulo={paraTodos ? 'Nuevo aviso para todos' : 'Nuevo recordatorio'}
      ocupado={crear.isPending}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={crear.isPending} onCancelar={onCerrar} textoGuardar={cuando === 'programar' ? 'Programar' : 'Registrar'} />}
    >
      <form id={FORM_ID} onSubmit={enviar} noValidate>
        <Campo id="rec-titulo" etiqueta="Título" error={errors.titulo?.message}>
          <input id="rec-titulo" className="form-control" maxLength={80} autoFocus placeholder={esRepuestos() ? 'Ej: Pedir filtros de aceite al proveedor' : 'Ej: Pedir amoxicilina a la droguería'} {...register('titulo')} />
        </Campo>
        <Campo id="rec-mensaje" etiqueta="Detalle (opcional)" error={errors.mensaje?.message}>
          <textarea id="rec-mensaje" className="form-control" rows={2} maxLength={300} placeholder={esRepuestos() ? 'Ej: quedan 2 unidades, pedir 10' : 'Ej: quedan 2 cajas, pedir 10'} {...register('mensaje')} />
        </Campo>

        <div className="form-group form-group-sm">
          <label>¿Cuándo avisar?</label>
          <div className="radio">
            <label>
              <input type="radio" className="ace" value="ahora" {...register('cuando')} />
              <span className="lbl"> Ahora</span>
            </label>
          </div>
          <div className="radio">
            <label>
              <input type="radio" className="ace" value="programar" {...register('cuando')} />
              <span className="lbl"> En una fecha y hora</span>
            </label>
          </div>
        </div>
        {cuando === 'programar' && (
          <Campo id="rec-fecha" etiqueta="Fecha y hora del aviso" error={errors.fechaAviso?.message}>
            <Controller
              control={control}
              name="fechaAviso"
              render={({ field }) => <CampoFechaHora id="rec-fecha" valor={field.value} onCambiar={field.onChange} min={isoDeFecha(new Date())} />}
            />
          </Campo>
        )}

        {puedeAvisarATodos && (
          <div className="form-group form-group-sm">
            <Interruptor id="rec-todos" etiqueta="Enviar a todos los usuarios (aviso)" {...register('paraTodos')} />
            <span className="help-block">Si no, el recordatorio es solo para ti.</span>
          </div>
        )}
      </form>
    </Modal>
  );
}
