import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/shared/components/Modal';
import { Campo } from '@/shared/components/Campo';
import { AlertaError } from '@/shared/components/AlertaError';
import { CargandoPagina } from '@/shared/components/Cargando';
import { copiarTexto } from '@/shared/utils/copiar';
import { notificar } from '@/shared/utils/notificar';
import { accesoApi, type EnlaceAcceso } from './api';
import { MESSENGER_WEB, enlacesCompartir, esCelular, puedeCompartirNativo, textoCompartir } from './mensaje';

interface Destino {
  id: string;
  nombre: string;
  /** Ícono Font Awesome (sin fa-). */
  icono: string;
  /** Clase de color del círculo (ver .compartir-circulo en farmacia.css). */
  color: string;
  accion: (e: EnlaceAcceso) => void | Promise<void>;
}

const abrir = (url: string) => {
  window.open(url, '_blank', 'noopener');
};

const copiar = async (texto: string, que = 'Enlace') => {
  if (await copiarTexto(texto)) {
    notificar.exito(`${que} copiado`);
    return true;
  }
  notificar.error('No se pudo copiar. Selecciona la dirección y cópiala con Ctrl+C.');
  return false;
};

const DESTINOS: Destino[] = [
  { id: 'whatsapp', nombre: 'WhatsApp', icono: 'whatsapp', color: 'whatsapp', accion: (e) => abrir(enlacesCompartir.whatsapp(e)) },
  {
    id: 'messenger',
    nombre: 'Messenger',
    icono: 'comment',
    color: 'messenger',
    accion: async (e) => {
      if (esCelular()) {
        window.location.href = enlacesCompartir.messengerMovil(e);
        return;
      }
      // En PC: se copia el enlace y se abre Messenger para pegarlo en el chat.
      if (await copiarTexto(e.url)) notificar.info('Enlace copiado: pégalo en el chat de Messenger con Ctrl+V.');
      abrir(MESSENGER_WEB);
    },
  },
  { id: 'telegram', nombre: 'Telegram', icono: 'paper-plane', color: 'telegram', accion: (e) => abrir(enlacesCompartir.telegram(e)) },
  { id: 'correo', nombre: 'Correo', icono: 'envelope', color: 'correo', accion: (e) => void (window.location.href = enlacesCompartir.correo(e)) },
  { id: 'copiar', nombre: 'Copiar enlace', icono: 'link', color: 'copiar', accion: (e) => void copiar(e.url) },
];

const MAS_OPCIONES: Destino = {
  id: 'mas',
  nombre: 'Más opciones',
  icono: 'share-alt',
  color: 'mas',
  accion: async (e) => {
    try {
      await navigator.share({ title: textoCompartir(e), text: textoCompartir(e), url: e.url });
    } catch {
      /* el usuario cerró el menú de compartir */
    }
  },
};

// "Compartir acceso" (menú del usuario, permiso "configuracion"):
// dirección base del sistema para entrar desde otras PCs, con botones para compartirla.
export function CompartirAccesoModal({ onCerrar }: { onCerrar: () => void }) {
  // Siempre se pide de nuevo: la IP de la PC puede haber cambiado.
  const consulta = useQuery({ queryKey: ['acceso', 'enlace'], queryFn: accesoApi.enlace, staleTime: 0, gcTime: 0 });
  const enlace = consulta.data;
  const sinRed = enlace?.url.includes('localhost') ?? false;
  const destinos = puedeCompartirNativo() ? [...DESTINOS, MAS_OPCIONES] : DESTINOS;

  return (
    <Modal
      abierto
      tamano="md"
      icono="share-alt"
      titulo="Compartir acceso al sistema"
      onCerrar={onCerrar}
      pie={
        <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>
          Cerrar
        </button>
      }
    >
      {consulta.isLoading && <CargandoPagina texto="Buscando la dirección del sistema…" />}
      {consulta.isError && <AlertaError error={consulta.error} titulo="No se pudo obtener la dirección" onReintentar={() => void consulta.refetch()} compacta />}

      {enlace && (
        <>
          <p className="text-muted">
            Comparte esta dirección con quienes usan el sistema en otras PCs{enlace.publico ? '.' : ' conectadas a la misma red de la tienda.'}
          </p>

          {enlace.descarga && !sinRed && !enlace.publico && (
            <p>
              <a className="btn btn-sm btn-primary" href={enlace.descarga} download>
                <i className="ace-icon fa fa-download" aria-hidden="true" /> Descargar BITSYS Connect
              </a>
            </p>
          )}

          {sinRed && (
            <div className="alert alert-warning">
              <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> Esta PC no está conectada a ninguna red: las otras PCs no podrán entrar.
            </div>
          )}

          <Campo id="acceso-url" etiqueta="Dirección del sistema">
            <div className="input-group input-group-sm">
              <input id="acceso-url" className="form-control" readOnly value={enlace.url} onFocus={(e) => e.target.select()} />
              <span className="input-group-btn">
                <button type="button" className="btn btn-sm btn-default" onClick={() => void copiar(enlace.url, 'Dirección')}>
                  <i className="ace-icon fa fa-copy" aria-hidden="true" /> Copiar
                </button>
              </span>
            </div>
          </Campo>

          <div className="compartir-en">
            <div className="compartir-en-titulo">Compartir en</div>
            <div className="compartir-en-opciones">
              {destinos.map((d) => (
                <button key={d.id} type="button" className="compartir-opcion" onClick={() => void d.accion(enlace)} title={d.nombre}>
                  <span className={`compartir-circulo compartir-${d.color}`}>
                    <i className={`ace-icon fa fa-${d.icono}`} aria-hidden="true" />
                  </span>
                  <span className="compartir-nombre">{d.nombre}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
