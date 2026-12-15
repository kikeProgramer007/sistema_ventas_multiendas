import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Modal de Bootstrap 3 / Ace controlado por React (sin jQuery).
// - Se cierra con Escape o con clic fuera (salvo que esté ocupado guardando).
// - Mueve el foco al primer campo y lo devuelve al botón que lo abrió al cerrar.

type Tamano = 'sm' | 'md' | 'lg' | 'xl' | 'full';

interface Props {
  abierto: boolean;
  titulo: ReactNode;
  icono?: string;
  onCerrar: () => void;
  children: ReactNode;
  pie?: ReactNode;
  tamano?: Tamano;
  /** Mientras es true no se puede cerrar (ej: guardando). */
  ocupado?: boolean;
  /** Clase extra del diálogo (ej. tabla ancha). */
  classNameDialogo?: string;
}

export function Modal({ abierto, titulo, icono, onCerrar, children, pie, tamano = 'md', ocupado = false, classNameDialogo = '' }: Props) {
  const tituloId = useId();
  const dialogoRef = useRef<HTMLDivElement>(null);
  const cerrarRef = useRef(onCerrar);
  const ocupadoRef = useRef(ocupado);

  useEffect(() => {
    cerrarRef.current = onCerrar;
    ocupadoRef.current = ocupado;
  });

  useEffect(() => {
    if (!abierto) return;
    const enfocadoAntes = document.activeElement as HTMLElement | null;
    document.body.classList.add('modal-open');

    const primerCampo = dialogoRef.current?.querySelector<HTMLElement>(
      'input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea, button.btn-primary',
    );
    primerCampo?.focus();

    const alTecla = (e: KeyboardEvent) => {
      const abiertos = document.querySelectorAll('.modal-raiz .modal.in');
      if (!abiertos[abiertos.length - 1]?.contains(dialogoRef.current) || document.querySelector('.swal2-container')) return;
      // defaultPrevented: un control interno (ej: un select abierto) ya usó el Escape.
      if (e.key === 'Escape' && !e.defaultPrevented && !ocupadoRef.current) cerrarRef.current();
      if (e.key === 'Tab') atraparFoco(e, dialogoRef.current);
    };
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('keydown', alTecla);
      if (!document.querySelector('.modal-raiz .modal.in')) document.body.classList.remove('modal-open');
      enfocadoAntes?.focus();
    };
  }, [abierto]);

  if (!abierto) return null;

  const clasesDialogo = [
    'modal-dialog',
    tamano === 'lg' && 'modal-lg',
    tamano === 'xl' && 'modal-xl',
    tamano === 'full' && 'modal-full',
    tamano === 'sm' && 'modal-sm',
    classNameDialogo,
  ]
    .filter(Boolean)
    .join(' ');

  return createPortal(
    <div className="pharmacy-app tema-compacto modal-raiz">
      <div className="modal-backdrop fade in" />
      <div
        className="modal fade in"
        style={{ display: 'block' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !ocupado) onCerrar();
        }}
      >
        <div className={clasesDialogo} ref={dialogoRef}>
          <div className="modal-content">
            <div className="modal-header">
              <button type="button" className="close" aria-label="Cerrar" onClick={onCerrar} disabled={ocupado}>
                <span aria-hidden="true">&times;</span>
              </button>
              <h4 className="modal-title" id={tituloId}>
                {icono && <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" />} {titulo}
              </h4>
            </div>
            <div className="modal-body">{children}</div>
            {pie && <div className="modal-footer">{pie}</div>}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Mantiene el Tab dentro del modal (accesibilidad).
function atraparFoco(e: KeyboardEvent, contenedor: HTMLElement | null) {
  if (!contenedor) return;
  const enfocables = contenedor.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled])',
  );
  if (enfocables.length === 0) return;
  const primero = enfocables[0];
  const ultimo = enfocables[enfocables.length - 1];
  if (e.shiftKey && document.activeElement === primero) {
    e.preventDefault();
    ultimo.focus();
  } else if (!e.shiftKey && document.activeElement === ultimo) {
    e.preventDefault();
    primero.focus();
  }
}
