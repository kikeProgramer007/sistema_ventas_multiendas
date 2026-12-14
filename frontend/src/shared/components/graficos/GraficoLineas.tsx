import { useState } from 'react';
import { useAncho } from './useAncho';

export interface PuntoLinea {
  etiqueta: string;
  /** Texto del tooltip (ej: "29/11 14:00"). */
  detalle: string;
  valor: number;
  /** Texto secundario del tooltip (ej: "3 ventas"). */
  extra?: string;
}

interface Props {
  puntos: PuntoLinea[];
  formato?: (v: number) => string;
  alto?: number;
}

const M = { arriba: 12, derecha: 14, abajo: 26, izquierda: 52 };

/** Gráfico de líneas con área (como "Sale Stats" de Ace / Flot): grilla punteada, puntos y tooltip. */
export function GraficoLineas({ puntos, formato = (v) => v.toFixed(2), alto = 230 }: Props) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [activo, setActivo] = useState<number | null>(null);
  const w = ancho - M.izquierda - M.derecha;
  const h = alto - M.arriba - M.abajo;
  const maximo = escalaMaxima(Math.max(0, ...puntos.map((p) => p.valor)));
  const x = (i: number) => (puntos.length <= 3 ? M.izquierda + ((i + 0.5) * w) / puntos.length : M.izquierda + (puntos.length <= 1 ? w / 2 : (i * w) / (puntos.length - 1)));
  const y = (v: number) => M.arriba + h - (v / maximo) * h;
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join(' ');
  const area = puntos.length ? `${linea} L${x(puntos.length - 1)},${M.arriba + h} L${x(0)},${M.arriba + h} Z` : '';
  // Cuántas etiquetas entran en el eje X sin encimarse.
  const cada = Math.max(1, Math.ceil(puntos.length / Math.max(1, Math.floor(w / 58))));
  const marcas = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maximo);
  const p = activo !== null ? puntos[activo] : null;
  const pocos = puntos.length <= 3;
  const anchoColumna = Math.min(70, w / Math.max(1, puntos.length) / 2);

  return (
    <div ref={ref} className="grafico grafico-lineas" style={{ height: alto }} onMouseLeave={() => setActivo(null)}>
      <svg width={ancho} height={alto} role="img" aria-label="Gráfico de ventas">
        {marcas.map((m) => (
          <g key={m}>
            <line x1={M.izquierda} x2={M.izquierda + w} y1={y(m)} y2={y(m)} className="grafico-grilla" />
            <text x={M.izquierda - 6} y={y(m) + 4} textAnchor="end" className="grafico-eje">{abreviar(m)}</text>
          </g>
        ))}
        {puntos.map((pt, i) =>
          i % cada === 0 ? (
            <text key={i} x={x(i)} y={alto - 8} textAnchor="middle" className="grafico-eje">{pt.etiqueta}</text>
          ) : null,
        )}
        {pocos ? (
          // Con muy pocos puntos (ej: la caja abrió hace una hora) se ven mejor columnas.
          puntos.map((pt, i) => (
            <rect key={i} x={x(i) - anchoColumna / 2} y={y(pt.valor)} width={anchoColumna} height={M.arriba + h - y(pt.valor)} className="grafico-columna" />
          ))
        ) : (
          <>
            <path d={area} className="grafico-area" />
            <path d={linea} className="grafico-linea" />
          </>
        )}
        {puntos.map((pt, i) => (
          pocos ? null : <circle key={i} cx={x(i)} cy={y(pt.valor)} r={activo === i ? 5 : puntos.length > 40 ? 0 : 3} className="grafico-punto" />
        ))}
        {/* Franjas invisibles para el tooltip */}
        {puntos.map((_, i) => (
          <rect key={i} x={x(i) - w / Math.max(1, puntos.length) / 2} y={M.arriba} width={w / Math.max(1, puntos.length)} height={h} fill="transparent" onMouseEnter={() => setActivo(i)} />
        ))}
        {activo !== null && <line x1={x(activo)} x2={x(activo)} y1={M.arriba} y2={M.arriba + h} className="grafico-guia" />}
      </svg>
      {p && activo !== null && (
        <div className="grafico-globo" style={{ left: Math.min(ancho - 150, Math.max(0, x(activo) - 70)), top: Math.max(0, y(p.valor) - 62) }}>
          <strong>{p.detalle}</strong>
          <span>Bs {formato(p.valor)}</span>
          {p.extra && <small>{p.extra}</small>}
        </div>
      )}
    </div>
  );
}

/** Tope "redondo" del eje Y (ej: 437 -> 500). */
function escalaMaxima(v: number) {
  if (v <= 0) return 10;
  const base = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((f) => f * base).find((t) => t >= v) ?? v;
}

function abreviar(v: number) {
  return v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : String(Math.round(v));
}
