import { useState } from 'react';
import { Modal } from '@/shared/components/Modal';
import { Campo } from '@/shared/components/Campo';
import { ApiError } from '@/shared/api/http';
import { copiarTexto } from '@/shared/utils/copiar';
import { notificar } from '@/shared/utils/notificar';
import { useConfiguracion } from '@/features/configuracion/hooks';
import { useActivarLicencia, useActivarManual, useLicencia } from './hooks';
import { enlaceWhatsApp } from './contacto';

type Pestana = 'serial' | 'manual';

// "Activar sistema": con el serial (por internet, una sola vez) o, sin internet,
// con el código de activación que Bitsys genera a partir del código de equipo.
export function ActivarLicenciaModal({ onCerrar }: { onCerrar: () => void }) {
  const { data: licencia } = useLicencia();
  const { data: farmacia } = useConfiguracion();
  const activar = useActivarLicencia();
  const activarManual = useActivarManual();
  const [pestana, setPestana] = useState<Pestana>('serial');
  const [serial, setSerial] = useState('');
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ocupado = activar.isPending || activarManual.isPending;
  const equipo = licencia?.equipo ?? '';

  const cambiarPestana = (p: Pestana) => {
    setPestana(p);
    setError(null);
  };

  const alActivar = (empresa: string | null) => {
    notificar.exito(`Sistema activado${empresa ? ` para ${empresa}` : ''}. ¡Gracias!`);
    onCerrar();
  };

  const conSerial = async () => {
    if (serial.trim().length < 10) return setError('Escribe el serial completo (ej: FARM-XXXXX-XXXXX-XXXXX).');
    setError(null);
    try {
      alActivar((await activar.mutateAsync(serial.trim())).empresa);
    } catch (e) {
      if (e instanceof ApiError && e.codigo === 'LICENCIA_SIN_CONEXION') {
        setPestana('manual');
        setError('No se pudo conectar con el servidor de licencias (¿hay internet?). Puedes activar sin internet con estos pasos.');
      } else setError(e instanceof Error ? e.message : 'No se pudo activar.');
    }
  };

  const conCodigo = async () => {
    if (codigo.trim().length < 40) return setError('Pega el código de activación completo que te envió Bitsys.');
    setError(null);
    try {
      alActivar((await activarManual.mutateAsync(codigo.trim())).empresa);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo activar.');
    }
  };

  const mensajeBitsys = [
    'Hola, quiero activar BITSYS Comercial.',
    `Farmacia: ${farmacia?.nombre ?? ''}`,
    serial.trim() ? `Serial: ${serial.trim()}` : 'Serial: (escríbelo aquí)',
    `Código de equipo: ${equipo}`,
  ].join('\n');

  return (
    <Modal
      abierto
      tamano="md"
      icono="key"
      titulo="Activar sistema"
      ocupado={ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar} disabled={ocupado}>
            Cerrar
          </button>
          <button type="button" className="btn btn-sm btn-primary" disabled={ocupado} onClick={() => void (pestana === 'serial' ? conSerial() : conCodigo())}>
            <i className={`ace-icon fa ${ocupado ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Activar
          </button>
        </>
      }
    >
      <ul className="nav nav-tabs" role="tablist" style={{ marginBottom: 12 }}>
        {(
          [
            ['serial', 'key', 'Con el serial'],
            ['manual', 'whatsapp', 'Sin internet'],
          ] as const
        ).map(([id, icono, texto]) => (
          <li key={id} className={pestana === id ? 'active' : undefined} role="presentation">
            <a href={`#${id}`} role="tab" aria-selected={pestana === id} onClick={(e) => { e.preventDefault(); cambiarPestana(id); }}>
              <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" /> {texto}
            </a>
          </li>
        ))}
      </ul>

      {error && (
        <div className="alert alert-danger" role="alert">
          <i className="ace-icon fa fa-exclamation-circle" aria-hidden="true" /> {error}
        </div>
      )}

      {pestana === 'serial' ? (
        <form onSubmit={(e) => { e.preventDefault(); void conSerial(); }} noValidate>
          <p className="text-muted">Escribe el serial que te entregó Bitsys. Se necesita internet solo esta vez; después el sistema funciona sin conexión.</p>
          <Campo id="licencia-serial" etiqueta="Serial">
            <input
              id="licencia-serial"
              className="form-control"
              placeholder="FARM-XXXXX-XXXXX-XXXXX"
              autoComplete="off"
              spellCheck={false}
              style={{ textTransform: 'uppercase', letterSpacing: 1 }}
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
            />
          </Campo>
        </form>
      ) : (
        <>
          <ol className="pasos-activacion">
            <li>
              Envía a Bitsys tu serial y este <strong>código de equipo</strong>:
              <div className="input-group input-group-sm" style={{ margin: '6px 0' }}>
                <input className="form-control codigo-equipo" readOnly value={equipo || 'No se pudo leer el código de esta PC'} onFocus={(e) => e.target.select()} aria-label="Código de equipo" />
                <span className="input-group-btn">
                  <button type="button" className="btn btn-sm btn-default" disabled={!equipo} onClick={() => void copiarTexto(equipo).then((ok) => ok && notificar.exito('Código copiado'))}>
                    <i className="ace-icon fa fa-copy" aria-hidden="true" /> Copiar
                  </button>
                  <a className="btn btn-sm btn-success" href={enlaceWhatsApp(mensajeBitsys)} target="_blank" rel="noopener noreferrer">
                    <i className="ace-icon fa fa-whatsapp" aria-hidden="true" /> WhatsApp
                  </a>
                </span>
              </div>
            </li>
            <li>Bitsys te responde con un código de activación. Pégalo aquí:</li>
          </ol>
          <Campo id="licencia-codigo" etiqueta="Código de activación">
            <textarea id="licencia-codigo" className="form-control" rows={4} style={{ minHeight: 90, height: 'auto', fontFamily: 'monospace', fontSize: 12 }} spellCheck={false} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </Campo>
        </>
      )}
    </Modal>
  );
}
