/** Toast estilo Ace / Gritter (sin jQuery): esquina superior derecha. */

export type TonoGritter = 'info' | 'success' | 'warning' | 'error';

export interface OpcionesGritter {
  titulo: string;
  texto?: string;
  tono?: TonoGritter;
  /** Ícono Font Awesome sin el prefijo fa- (ej: bell, clock-o). */
  icono?: string;
  /** ms; 0 = se queda hasta cerrar. */
  tiempo?: number;
}

const MAX = 4;
let siguienteId = 1;

function contenedor(): HTMLElement {
  let el = document.getElementById('gritter-notice-wrapper');
  if (!el) {
    el = document.createElement('div');
    el.id = 'gritter-notice-wrapper';
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  return el;
}

function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

/** Muestra un aviso Gritter Ace. Devuelve función para cerrarlo. */
export function mostrarGritter(opciones: OpcionesGritter): () => void {
  const wrap = contenedor();
  while (wrap.children.length >= MAX) wrap.firstElementChild?.remove();

  const id = `gritter-item-${siguienteId++}`;
  const tiempo = opciones.tiempo ?? 6000;
  const tono = opciones.tono ?? 'info';
  const icono = opciones.icono ?? 'bell';
  const item = document.createElement('div');
  item.id = id;
  item.className = `gritter-item-wrapper gritter-${tono}`;
  item.innerHTML = `
    <div class="gritter-top"></div>
    <div class="gritter-item">
      <div class="gritter-close" role="button" tabindex="0" aria-label="Cerrar"></div>
      <div class="gritter-image gritter-icono" aria-hidden="true"><i class="ace-icon fa fa-${escapar(icono)}"></i></div>
      <div class="gritter-with-image">
        <span class="gritter-title">${escapar(opciones.titulo)}</span>
        ${opciones.texto ? `<p>${escapar(opciones.texto)}</p>` : ''}
      </div>
      <div class="gritter-clear"></div>
    </div>
    <div class="gritter-bottom"></div>`;

  let timer: ReturnType<typeof setTimeout> | undefined;
  let cerrado = false;

  const cerrar = () => {
    if (cerrado) return;
    cerrado = true;
    if (timer) clearTimeout(timer);
    item.classList.add('gritter-saliendo');
    window.setTimeout(() => item.remove(), 280);
  };

  const reiniciar = () => {
    if (tiempo <= 0 || cerrado) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(cerrar, tiempo);
  };

  item.querySelector('.gritter-close')?.addEventListener('click', cerrar);
  item.querySelector('.gritter-close')?.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') {
      e.preventDefault();
      cerrar();
    }
  });
  item.addEventListener('mouseenter', () => {
    item.classList.add('hover');
    if (timer) clearTimeout(timer);
  });
  item.addEventListener('mouseleave', () => {
    item.classList.remove('hover');
    reiniciar();
  });

  wrap.appendChild(item);
  // Entrada suave
  requestAnimationFrame(() => item.classList.add('gritter-visible'));
  reiniciar();
  return cerrar;
}
