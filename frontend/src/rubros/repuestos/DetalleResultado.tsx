import type { ResumenRepuesto } from '@/features/ventas/types';
import './mostrador.css';

const MAXIMO_VEHICULOS = 2;

/**
 * Datos del repuesto en una fila del buscador de venta y cotización: parte, OEM, estante y los
 * vehículos compatibles (primero los que coinciden con lo escrito), sin salir de la pantalla.
 */
export function DetalleResultado({ r, equivalenteDe }: { r: ResumenRepuesto; equivalenteDe: string | null }) {
  const vehiculos = [...r.compatibles].sort((a, b) => Number(b.coincide) - Number(a.coincide));
  const visibles = vehiculos.slice(0, MAXIMO_VEHICULOS);
  const resto = vehiculos.length - visibles.length;
  return (
    <span className="detalle-repuesto">
      {equivalenteDe && (
        <span className="label label-sm label-purple arrowed-right" title={`Es equivalente de ${equivalenteDe}`}>
          <i className="ace-icon fa fa-exchange" aria-hidden="true" /> Equivalente de {equivalenteDe}
        </span>
      )}
      <small className="resultado-meta">
        {r.parte && <span>Parte <b>{r.parte}</b></span>}
        {r.oem && <span>OEM <b>{r.oem}</b></span>}
        {r.marca && <span className="resultado-lab">{r.marca}</span>}
        {r.ubicacion && (
          <span className="repuesto-estante" title="Ubicación">
            <i className="ace-icon fa fa-map-marker" aria-hidden="true" /> {r.ubicacion}
          </span>
        )}
      </small>
      {visibles.length > 0 && (
        <small className="resultado-meta repuesto-vehiculos">
          <i className="ace-icon fa fa-truck" aria-hidden="true" />
          {visibles.map((v) => (
            <span key={v.vehiculo} className={v.coincide ? 'vehiculo-coincide' : undefined}>
              {v.coincide && <i className="ace-icon fa fa-check" aria-label="Coincide con la búsqueda" />} {v.vehiculo}
            </span>
          ))}
          {resto > 0 && (
            <span className="text-muted" title={vehiculos.slice(MAXIMO_VEHICULOS).map((v) => v.vehiculo).join('\n')}>
              +{resto} más
            </span>
          )}
        </small>
      )}
    </span>
  );
}
