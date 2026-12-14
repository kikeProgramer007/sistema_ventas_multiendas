import { useState } from 'react';
import { Modal } from './Modal';
import { Campo } from './Campo';
import { notificar } from '@/shared/utils/notificar';
import { ApiError } from '@/shared/api/http';

export interface CampoAltaRapida {
  nombre: string;
  etiqueta: string;
  placeholder?: string;
  maxLength?: number;
  requerido?: boolean;
  inputMode?: 'text' | 'tel' | 'numeric';
}

interface Props<T> {
  titulo: string;
  icono?: string;
  campos: CampoAltaRapida[];
  /** Valores iniciales (ej: el nombre que se estaba buscando). */
  inicial?: Record<string, string>;
  guardar: (datos: Record<string, string>) => Promise<T>;
  onCreado: (registro: T) => void;
  onCerrar: () => void;
}

// Modal chico para registrar algo nuevo sin salir del formulario actual
// (proveedor en una compra, cliente en la caja, laboratorio en un producto...).
export function AltaRapidaModal<T>({ titulo, icono = 'plus-circle', campos, inicial = {}, guardar, onCreado, onCerrar }: Props<T>) {
  const [datos, setDatos] = useState<Record<string, string>>(() =>
    Object.fromEntries(campos.map((c) => [c.nombre, inicial[c.nombre] ?? ''])),
  );
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);
  const formId = `form-alta-${campos.map((c) => c.nombre).join('-')}`;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const faltan = Object.fromEntries(campos.filter((c) => c.requerido && !datos[c.nombre].trim()).map((c) => [c.nombre, `Ingresa ${c.etiqueta.toLowerCase()}`]));
    setErrores(faltan);
    if (Object.keys(faltan).length) return;
    setGuardando(true);
    try {
      const creado = await guardar(Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, v.trim()])));
      const nombre = titulo.replace(/^Nuev[oa] /, '');
      notificar.exito(`${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${titulo.startsWith('Nueva ') ? 'registrada' : 'registrado'}`);
      onCreado(creado);
      onCerrar();
    } catch (error) {
      if (error instanceof ApiError && error.errores.length) {
        setErrores(Object.fromEntries(error.errores.map((x) => [x.campo, x.mensaje])));
      } else notificar.error(error);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal abierto tamano="sm" icono={icono} titulo={titulo} ocupado={guardando} onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" form={formId} className="btn btn-sm btn-primary" disabled={guardando}>
            <i className={`ace-icon fa ${guardando ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Guardar
          </button>
        </>
      }>
      <form id={formId} onSubmit={(e) => void enviar(e)} noValidate autoComplete="off">
        {campos.map((c, i) => (
          <Campo key={c.nombre} id={`alta-${c.nombre}`} etiqueta={c.etiqueta} error={errores[c.nombre]}>
            <input id={`alta-${c.nombre}`} className="form-control" placeholder={c.placeholder} maxLength={c.maxLength ?? 100}
              inputMode={c.inputMode} autoFocus={i === 0}
              value={datos[c.nombre]} onChange={(e) => setDatos((d) => ({ ...d, [c.nombre]: e.target.value }))} />
          </Campo>
        ))}
      </form>
    </Modal>
  );
}
