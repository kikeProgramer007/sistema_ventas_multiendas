import { useEffect, useRef, useState } from 'react';
import { reducirImagen } from '@/shared/utils/imagenes';
import { notificar } from '@/shared/utils/notificar';

/** Lo que el usuario hizo con la foto en el formulario (se aplica al guardar el producto). */
export type CambioImagen = { tipo: 'ninguno' } | { tipo: 'nueva'; archivo: Blob; vista: string } | { tipo: 'quitar' };

interface Props {
  /** URL de la foto guardada (null si no tiene). */
  actual: string | null;
  cambio: CambioImagen;
  onCambiar: (cambio: CambioImagen) => void;
}

// Foto del producto en el formulario: vista previa, elegir/cambiar (o sacar con la cámara del celular) y quitar.
export function SelectorImagen({ actual, cambio, onCambiar }: Props) {
  const entrada = useRef<HTMLInputElement>(null);
  const [procesando, setProcesando] = useState(false);
  const vista = cambio.tipo === 'nueva' ? cambio.vista : cambio.tipo === 'quitar' ? null : actual;

  // Libera la vista previa en memoria cuando se reemplaza o se cierra el formulario.
  const vistaNueva = cambio.tipo === 'nueva' ? cambio.vista : null;
  useEffect(() => () => {
    if (vistaNueva) URL.revokeObjectURL(vistaNueva);
  }, [vistaNueva]);

  const elegir = async (archivo: File | undefined) => {
    if (entrada.current) entrada.current.value = '';
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) return notificar.error('Elige una imagen (JPG, PNG o WEBP).');
    setProcesando(true);
    try {
      const reducida = await reducirImagen(archivo);
      onCambiar({ tipo: 'nueva', archivo: reducida, vista: URL.createObjectURL(reducida) });
    } catch (e) {
      notificar.error(e instanceof Error ? e.message : 'No se pudo procesar la imagen.');
    } finally {
      setProcesando(false);
    }
  };

  return (
    <div className="selector-imagen">
      <button type="button" className="selector-imagen-vista" title={vista ? 'Cambiar foto' : 'Agregar foto'} onClick={() => entrada.current?.click()} disabled={procesando}>
        {procesando ? (
          <i className="ace-icon fa fa-spinner fa-spin bigger-200" aria-hidden="true" />
        ) : vista ? (
          <img src={vista} alt="Foto del producto" />
        ) : (
          <span className="selector-imagen-vacia">
            <i className="ace-icon fa fa-camera bigger-200" aria-hidden="true" />
            <small>Agregar foto</small>
          </span>
        )}
      </button>
      <div className="selector-imagen-acciones">
        <button type="button" className="btn btn-minier btn-white btn-primary" disabled={procesando} onClick={() => entrada.current?.click()}>
          <i className="ace-icon fa fa-picture-o" aria-hidden="true" /> {vista ? 'Cambiar' : 'Elegir'}
        </button>
        {vista && (
          <button type="button" className="btn btn-minier btn-white btn-danger" disabled={procesando}
            onClick={() => onCambiar(actual ? { tipo: 'quitar' } : { tipo: 'ninguno' })}>
            <i className="ace-icon fa fa-trash-o" aria-hidden="true" /> Quitar
          </button>
        )}
      </div>
      <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Foto del producto"
        onChange={(e) => void elegir(e.target.files?.[0])} />
    </div>
  );
}
