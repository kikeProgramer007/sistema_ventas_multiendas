import { useState } from 'react';

export interface PorcionTorta {
  etiqueta: string;
  valor: number;
  color: string;
  /** Texto adicional en la leyenda (ej: "4 ventas"). */
  detalle?: string;
}

interface Props {
  porciones: PorcionTorta[];
  formato?: (v: number) => string;
  tamano?: number;
}

/** Torta con porcentajes y leyenda a la derecha (como "Traffic Sources" de Ace / Flot Pie). */
export function GraficoTorta({ porciones, formato = (v) => v.toFixed(2), tamano = 170 }: Props) {
  const [activa, setActiva] = useState<number | null>(null);
  const total = porciones.reduce((s, p) => s + p.valor, 0);
  const r = tamano / 2 - 4;
  const c = tamano / 2;
  // Cada porción empieza donde terminó la anterior (desde las 12 en punto).
  const partes = porciones.map((p) => (total > 0 ? p.valor / total : 0));
  const con = porciones.map((p, i) => {
    const previas = partes.slice(0, i).reduce((s, x) => s + x, 0);
    const inicio = -Math.PI / 2 + previas * Math.PI * 2;
    return { ...p, parte: partes[i], inicio, fin: inicio + partes[i] * Math.PI * 2 };
  });

  return (
    <div className="grafico grafico-torta">
      <svg width={tamano} height={tamano} role="img" aria-label="Gráfico de torta">
        {total === 0 ? (
          <circle cx={c} cy={c} r={r} className="grafico-torta-vacia" />
        ) : (
          con.map((p, i) => {
            if (p.parte === 0) return null;
            const medio = (p.inicio + p.fin) / 2;
            const sale = activa === i ? 6 : 0;
            const dx = Math.cos(medio) * sale;
            const dy = Math.sin(medio) * sale;
            const camino =
              p.parte >= 0.9999
                ? `M${c},${c - r} A${r},${r} 0 1,1 ${c - 0.01},${c - r} Z`
                : `M${c},${c} L${c + r * Math.cos(p.inicio)},${c + r * Math.sin(p.inicio)} A${r},${r} 0 ${p.parte > 0.5 ? 1 : 0},1 ${c + r * Math.cos(p.fin)},${c + r * Math.sin(p.fin)} Z`;
            return (
              <g key={p.etiqueta} transform={`translate(${dx},${dy})`} onMouseEnter={() => setActiva(i)} onMouseLeave={() => setActiva(null)}>
                <path d={camino} fill={p.color} stroke="#fff" strokeWidth={1.5} />
                {p.parte >= 0.06 && (
                  <text x={c + Math.cos(medio) * r * 0.62} y={c + Math.sin(medio) * r * 0.62 + 4} textAnchor="middle" className="grafico-torta-porcentaje">
                    {Math.round(p.parte * 100)}%
                  </text>
                )}
              </g>
            );
          })
        )}
      </svg>
      <ul className="grafico-leyenda">
        {con.map((p, i) => (
          <li key={p.etiqueta} className={activa === i ? 'activa' : ''} onMouseEnter={() => setActiva(i)} onMouseLeave={() => setActiva(null)}>
            <span className="grafico-leyenda-color" style={{ background: p.color }} />
            <span className="grafico-leyenda-texto">
              {p.etiqueta} <small>{Math.round(p.parte * 100)}%</small>
              <span className="grafico-leyenda-valor">Bs {formato(p.valor)}{p.detalle ? ` · ${p.detalle}` : ''}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
