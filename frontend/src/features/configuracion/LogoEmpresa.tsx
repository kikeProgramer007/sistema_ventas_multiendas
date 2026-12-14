import { useRef, useState } from 'react';
import { reducirImagen } from '@/shared/utils/imagenes';
import { notificar } from '@/shared/utils/notificar';
import { useLogo } from './hooks';

// Logo de la empresa: se guarda al elegirlo (no depende del botón "Guardar cambios").
// Se muestra en la pantalla de ingreso, en la barra superior y en el ticket.
export function LogoEmpresa({ logo }: { logo: string | null }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [procesando, setProcesando] = useState(false);
  const { subir, quitar, ocupado } = useLogo();
  const trabajando = procesando || ocupado;

  const elegir = async (archivo: File | undefined) => {
    if (entrada.current) entrada.current.value = '';
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) return notificar.error('Elige una imagen (PNG o JPG).');
    setProcesando(true);
    try {
      const reducido = await reducirImagen(archivo, 512, 0.9, 'png');
      await subir.mutateAsync(reducido);
      notificar.exito('Logo actualizado');
    } catch (e) {
      notificar.error(e instanceof Error && !('status' in e) ? e.message : e);
    } finally {
      setProcesando(false);
    }
  };

  const eliminar = async () => {
    if (!(await notificar.confirmar('¿Quitar el logo?', 'El sistema y el ticket se mostrarán sin logo.', 'Sí, quitar'))) return;
    try {
      await quitar.mutateAsync();
      notificar.exito('Logo quitado');
    } catch (e) {
      notificar.error(e);
    }
  };

  return (
    <div className="logo-empresa">
      <button type="button" className="logo-empresa-vista" onClick={() => entrada.current?.click()} disabled={trabajando} title={logo ? 'Cambiar logo' : 'Agregar logo'}>
        {trabajando ? (
          <i className="ace-icon fa fa-spinner fa-spin bigger-200" aria-hidden="true" />
        ) : logo ? (
          <img src={logo} alt="Logo de la empresa" />
        ) : (
          <span className="selector-imagen-vacia">
            <i className="ace-icon fa fa-picture-o bigger-200" aria-hidden="true" />
            <small>Agregar logo</small>
          </span>
        )}
      </button>
      <div>
        <p className="nota-stock">
          Aparece en la pantalla de ingreso, en la barra superior y en el ticket. Usa PNG con fondo transparente para que se vea mejor.
        </p>
        <div className="selector-imagen-acciones">
          <button type="button" className="btn btn-minier btn-white btn-primary" disabled={trabajando} onClick={() => entrada.current?.click()}>
            <i className="ace-icon fa fa-upload" aria-hidden="true" /> {logo ? 'Cambiar logo' : 'Subir logo'}
          </button>
          {logo && (
            <button type="button" className="btn btn-minier btn-white btn-danger" disabled={trabajando} onClick={() => void eliminar()}>
              <i className="ace-icon fa fa-trash-o" aria-hidden="true" /> Quitar
            </button>
          )}
        </div>
      </div>
      <input ref={entrada} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Logo de la empresa"
        onChange={(e) => void elegir(e.target.files?.[0])} />
    </div>
  );
}
