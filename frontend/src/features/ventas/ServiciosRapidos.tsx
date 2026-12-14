import { useState } from 'react';
import { useServicios, type Servicio } from '@/features/servicios/api';

/** Tarjetas visibles con la lista plegada (vienen primero los más vendidos del mes). */
const VISIBLES = 4;

/**
 * Servicios (consulta, inyectable, curación…) en tarjetas con su ícono y precio.
 * Plegado muestra los más vendidos; "Más servicios" despliega todos en el mismo lugar.
 */
export function ServiciosRapidos({ onAgregar }: { onAgregar: (s: Servicio) => void }) {
  const { data: servicios = [] } = useServicios();
  const [todos, setTodos] = useState(false);
  if (servicios.length === 0) return null;
  const sobran = servicios.length - VISIBLES;
  const lista = todos || sobran <= 1 ? servicios : servicios.slice(0, VISIBLES);

  return (
    <section className="servicios-rapidos" aria-label="Servicios rápidos">
      <div className="servicios-titulo">
        <i className="ace-icon fa fa-bolt" aria-hidden="true" /> Servicios rápidos
      </div>
      <div className="servicios-grilla">
        {lista.map((s) => (
          <button key={s.id} type="button" className="tarjeta-servicio" onClick={() => onAgregar(s)}
            title={s.precioCentavos > 0 ? `Agregar ${s.nombre} (Bs ${s.precio})` : `Agregar ${s.nombre} (el precio se escribe al cobrar)`}>
            <span className="tarjeta-servicio-icono"><i className={`ace-icon fa fa-${s.icono}`} aria-hidden="true" /></span>
            <span className="tarjeta-servicio-texto">
              <span className="tarjeta-servicio-nombre">{s.nombre}</span>
              <span className="tarjeta-servicio-precio">{s.precioCentavos > 0 ? `Bs ${s.precio}` : 'Precio al cobrar'}</span>
            </span>
          </button>
        ))}
        {sobran > 1 && (
          <button type="button" className="tarjeta-servicio tarjeta-servicio-mas" aria-expanded={todos} onClick={() => setTodos((v) => !v)}>
            {todos ? (
              <><i className="ace-icon fa fa-chevron-up" aria-hidden="true" /> Ver menos</>
            ) : (
              <><i className="ace-icon fa fa-ellipsis-h" aria-hidden="true" /> Más servicios ({sobran}) <i className="ace-icon fa fa-chevron-right" aria-hidden="true" /></>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
