// Mensajes al usuario con SweetAlert2 (mismo estilo que el sistema anterior).
// Cada tipo de mensaje toca su sonido del sistema (Configuración → Sonidos del sistema).
//  - exito / info / aviso / notificacion: notificación breve arriba a la derecha.
//    El sonido de notificación es exclusivo de las notificaciones (campana, recordatorios, otras cajas);
//    guardar un registro suena con su propio sonido de éxito para no confundirlos.
//  - error con texto: notificación breve (validaciones de la pantalla).
//  - error con un objeto de error: ventana con título, mensaje y "Ver detalle" plegado.
import Swal from 'sweetalert2';
import { describirError, textoDelDetalle, type InfoError } from './errores';
import { mostrarGritter, type TonoGritter } from './gritter';
import { reproducirSonido } from './sonidos';

const toast = Swal.mixin({
  toast: true,
  position: 'top-end',
  showConfirmButton: false,
  timer: 3000,
  timerProgressBar: true,
  customClass: { popup: 'pharmacy-notification' },
});

export interface OpcionesNotificacion {
  /** Texto secundario bajo el título. */
  texto?: string;
  tono?: TonoGritter;
  /** Ícono Font Awesome (sin fa-). */
  icono?: string;
}

export const notificar = {
  exito(mensaje: string) {
    reproducirSonido('exito');
    void toast.fire({ icon: 'success', title: mensaje });
  },
  /** Aviso informativo de la pantalla actual (sin sonido propio). */
  info(mensaje: string) {
    void toast.fire({ icon: 'info', title: mensaje, timer: 4000 });
  },
  /**
   * Notificación del sistema (campana, recordatorio, venta de otra caja).
   * Gritter estilo Ace + sonido de notificación.
   */
  notificacion(mensaje: string, opciones?: OpcionesNotificacion) {
    reproducirSonido('notificacion');
    mostrarGritter({
      titulo: mensaje,
      texto: opciones?.texto,
      tono: opciones?.tono ?? 'info',
      icono: opciones?.icono ?? 'bell',
      tiempo: 6000,
    });
  },
  aviso(mensaje: string) {
    reproducirSonido('advertencia');
    void toast.fire({ icon: 'warning', title: mensaje, timer: 5000 });
  },
  /** Texto → aviso breve. Error del backend o de la pantalla → ventana con detalle. */
  error(mensajeOError: unknown, titulo?: string) {
    if (typeof mensajeOError === 'string') {
      reproducirSonido('error');
      void toast.fire({ icon: 'error', title: mensajeOError, timer: 5000 });
      return;
    }
    void mostrarError(mensajeOError, titulo);
  },
  async confirmar(titulo: string, texto: string, textoBoton = 'Sí, continuar'): Promise<boolean> {
    reproducirSonido('advertencia');
    const resultado = await Swal.fire({
      title: titulo,
      text: texto,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: textoBoton,
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      focusCancel: true,
    });
    return resultado.isConfirmed;
  },
};

/** true si ya hay una ventana de SweetAlert abierta (para no tapar una con otra). */
export const hayVentanaAbierta = () => Swal.isVisible() && !Swal.getPopup()?.classList.contains('swal2-toast');

/** Aviso que el usuario debe leer y cerrar (ej: no se puede eliminar porque está en uso). */
export async function avisar(titulo: string, texto: string) {
  reproducirSonido('advertencia');
  await Swal.fire({ title: titulo, text: texto, icon: 'info', confirmButtonText: 'Entendido' });
}

/** Ventana de error: mensaje visible y el detalle técnico plegado ("Ver detalle"), con botón para copiarlo. */
export async function mostrarError(error: unknown, titulo?: string) {
  const info = describirError(error);
  reproducirSonido('error');
  await Swal.fire({
    icon: 'error',
    title: escapar(titulo ?? info.titulo),
    html: htmlDelError(info),
    confirmButtonText: 'Entendido',
    customClass: { popup: 'ventana-error' },
    didOpen: (ventana) => {
      const boton = ventana.querySelector<HTMLButtonElement>('.copiar-detalle');
      boton?.addEventListener('click', () => {
        void navigator.clipboard
          ?.writeText(textoDelDetalle(info))
          .then(() => (boton.innerHTML = '<i class="ace-icon fa fa-check"></i> Copiado'))
          .catch(() => (boton.textContent = 'No se pudo copiar'));
      });
    },
  });
}

function htmlDelError(info: InfoError): string {
  const filas = info.datos.map(([k, v]) => `<tr><th>${escapar(k)}</th><td>${escapar(v)}</td></tr>`).join('');
  const campos = info.errores.length
    ? `<ul class="detalle-error-campos">${info.errores
        .map((e) => `<li><strong>${escapar(e.campo || 'general')}:</strong> ${escapar(e.mensaje)}</li>`)
        .join('')}</ul>`
    : '';
  const tecnico = info.tecnico ? `<pre class="detalle-error-tecnico">${escapar(info.tecnico)}</pre>` : '';
  return `
    <p class="detalle-error-mensaje">${escapar(info.mensaje)}</p>
    <details class="detalle-error">
      <summary>Ver detalle</summary>
      <table class="detalle-error-datos">${filas}</table>
      ${campos}${tecnico}
      <button type="button" class="btn btn-xs btn-white copiar-detalle"><i class="ace-icon fa fa-copy"></i> Copiar detalle</button>
    </details>`;
}

function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}
