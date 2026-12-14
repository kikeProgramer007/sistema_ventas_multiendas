import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AltaRapidaModal } from '@/shared/components/AltaRapidaModal';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Campo } from '@/shared/components/Campo';
import { InputMonto } from '@/shared/components/InputMonto';
import { Modal } from '@/shared/components/Modal';
import { BotonesModal } from '@/shared/components/BotonesModal';
import { SelectBuscador } from '@/shared/components/SelectBuscador';
import { notificar } from '@/shared/utils/notificar';
import { esRepuestos } from '@/features/tienda/perfil';
import { marcarErroresDeCampos } from '@/shared/utils/errores';
import { useAuth } from '@/features/auth/AuthContext';
import { FormaPagoMovimiento, nombreCaja, saldoMovimiento } from '@/features/caja/MovimientosCaja';
import { useTurnoActual } from '@/features/caja/turnos';
import { ingresosApi, ingresosKeys, type CategoriaIngreso, useCategoriasIngreso, useRegistrarIngreso } from './api';

const FORM_ID = 'form-nuevo-ingreso';
const CAMPOS = ['categoriaId', 'descripcion', 'monto', 'metodo', 'montoQr'] as const;

const schema = z.object({
  categoriaId: z.number({ error: 'Elige la categoría' }).int().min(1, 'Elige la categoría'),
  descripcion: z.string().trim().min(3, 'Describe el ingreso (mínimo 3 caracteres)').max(200, 'Máximo 200 caracteres'),
  monto: z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Monto no válido (ej: 25.50)')
    .refine((v) => Number(v) > 0, 'El monto debe ser mayor a 0'),
  metodo: z.enum(['efectivo', 'qr', 'mixto'], { error: 'Elige cómo se recibió' }),
  // Solo en mixto: la parte por QR (el resto es efectivo)
  montoQr: z.string().trim(),
}).superRefine((d, ctx) => {
  if (d.metodo !== 'mixto') return;
  const qr = Number(d.montoQr);
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(d.montoQr) || qr <= 0 || qr >= Number(d.monto)) {
    ctx.addIssue({ code: 'custom', path: ['montoQr'], message: 'Por QR debe ser más de 0 y menos del monto' });
  }
});
type Formulario = z.infer<typeof schema>;

// Registrar otro ingreso (reposición de cambio, aporte, cobro de deuda...). En efectivo entra a la caja abierta.
export function NuevoIngresoModal({ onCerrar }: { onCerrar: () => void }) {
  const categorias = useCategoriasIngreso();
  const { usuario, puede } = useAuth();
  const queryClient = useQueryClient();
  const [nuevaCategoria, setNuevaCategoria] = useState<string | null>(null);
  const turno = useTurnoActual();
  const registrar = useRegistrarIngreso();
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isValid },
  } = useForm<Formulario>({
    mode: 'onChange',
    resolver: zodResolver(schema),
    defaultValues: { categoriaId: 0, descripcion: '', monto: '', metodo: usuario?.esAdmin && turno.data === null ? 'qr' : 'efectivo', montoQr: '' },
  });
  const metodo = useWatch({ control, name: 'metodo' });
  const monto = useWatch({ control, name: 'monto' });
  const montoQr = useWatch({ control, name: 'montoQr' });
  // En mixto el efectivo se calcula solo: monto − QR
  const efectivoMixto = Math.round(Number(monto || 0) * 100) - Math.round(Number(montoQr || 0) * 100);
  const caja = turno.data;
  const saldo = saldoMovimiento(caja, monto, metodo, montoQr, false);
  const bloqueado = turno.isPending || turno.isError || saldo.insuficiente || (!caja && (!usuario?.esAdmin || metodo !== 'qr'));

  const enviar = handleSubmit(async (datos) => {
    if (bloqueado || registrar.isPending) return;
    try {
      const { montoQr: qr, ...resto } = datos;
      const resultado = await registrar.mutateAsync({ ...resto, ...(datos.metodo === 'mixto' ? { montoQr: qr } : {}) });
      notificar.exito(`Ingreso registrado · Efectivo Bs ${resultado.montoEfectivo} · QR Bs ${resultado.montoQr}`);
      onCerrar();
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, CAMPOS) ? 'Revisa los campos marcados' : error);
    }
  });

  return (
    <Modal
      abierto
      icono="plus-circle"
      titulo="Nuevo ingreso"
      ocupado={registrar.isPending || nuevaCategoria !== null}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} deshabilitado={!isValid || bloqueado} guardando={registrar.isPending} onCancelar={onCerrar} textoGuardar="Registrar ingreso" />}
    >
      <form id={FORM_ID} onSubmit={enviar} noValidate>
        <p className="text-muted">
          {turno.isError ? 'No se pudo consultar tu caja.' : turno.isPending ? 'Consultando tu caja…' :
            caja ? <strong>{nombreCaja(caja.id)} · {caja.usuario.nombre}</strong> : 'Fuera de caja · Solo QR. Para mover efectivo, abre tu caja en Arqueo de caja.'}
        </p>
        <div className="row">
          <div className="col-sm-6">
            <Campo id="ingreso-categoria" etiqueta="Categoría *" error={errors.categoriaId?.message}>
              <Controller
                control={control}
                name="categoriaId"
                render={({ field }) => (
                  <SelectBuscador
                    id="ingreso-categoria"
                    valor={field.value || null}
                    onCambiar={(id) => field.onChange(id ?? 0)}
                    opciones={categorias.data?.map((c) => ({ id: c.id, texto: c.nombre }))}
                    cargando={categorias.isLoading}
                    placeholder="Busca o elige una categoría"
                    textoAgregar="Nueva categoría de ingreso"
                    onAgregar={puede('ingresos') ? setNuevaCategoria : undefined}
                    invalido={!!errors.categoriaId}
                  />
                )}
              />
            </Campo>
          </div>
          <div className="col-sm-6">
            <Campo id="ingreso-monto" etiqueta="Monto recibido *" error={errors.monto?.message}>
              <div className="input-group">
                <span className="input-group-addon">Bs</span>
                <InputMonto id="ingreso-monto" className="form-control text-right" placeholder="0.00" autoFocus {...register('monto')} />
              </div>
            </Campo>
          </div>
        </div>
        <Campo id="ingreso-descripcion" etiqueta="Descripción *" error={errors.descripcion?.message}>
          <input id="ingreso-descripcion" className="form-control" maxLength={200} placeholder="Ej: Cambio en monedas traído del banco" {...register('descripcion')} />
        </Campo>
        <div className="form-group form-group-sm">
          <FormaPagoMovimiento campo={register('metodo')} cajaAbierta={!!caja} />
          {metodo === 'mixto' && (
            <div className={`montos-mixto${errors.montoQr ? ' has-error' : ''}`}>
              <div className="input-group input-group-sm">
                <span className="input-group-addon"><i className="ace-icon fa fa-qrcode" aria-hidden="true" /> QR</span>
                <InputMonto id="ingreso-monto-qr" className="form-control text-right" placeholder="0.00" aria-label="Parte por QR" {...register('montoQr')} />
              </div>
              <div className="input-group input-group-sm">
                <span className="input-group-addon"><i className="ace-icon fa fa-money" aria-hidden="true" /> Efectivo</span>
                <input className="form-control text-right pago-compra-calculado" readOnly tabIndex={-1} aria-label="Parte en efectivo (se calcula sola)"
                  value={efectivoMixto > 0 ? (efectivoMixto / 100).toFixed(2) : ''} placeholder="0.00" />
              </div>
              {errors.montoQr && <small className="help-block">{errors.montoQr.message}</small>}
            </div>
          )}
        </div>
      </form>
      {nuevaCategoria !== null && (
        <AltaRapidaModal<CategoriaIngreso>
          titulo="Nueva categoría de ingreso"
          campos={[{ nombre: 'nombre', etiqueta: 'Nombre', placeholder: esRepuestos() ? 'Ej: Alquiler del local' : 'Ej: Alquiler de vitrina', requerido: true, maxLength: 80 }]}
          inicial={{ nombre: nuevaCategoria }}
          guardar={({ nombre }) => ingresosApi.crearCategoria({ nombre })}
          onCreado={(categoria) => {
            queryClient.setQueryData<CategoriaIngreso[]>(ingresosKeys.categorias, (prev = []) =>
              [...prev.filter((c) => c.id !== categoria.id), categoria],
            );
            setValue('categoriaId', categoria.id, { shouldDirty: true, shouldValidate: true });
            void queryClient.invalidateQueries({ queryKey: ingresosKeys.categorias });
          }}
          onCerrar={() => setNuevaCategoria(null)}
        />
      )}
    </Modal>
  );
}
