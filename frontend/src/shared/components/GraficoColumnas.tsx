import { useState } from 'react';
import { useAncho } from '@/shared/hooks/useAncho';

// Gráfico de columnas de una sola serie (ej: ventas por día), en SVG y sin librerías.
// Reglas de la guía de visualización: un solo tono, columnas finas (máx. 24 px) con
// extremo redondeado de 4 px, eje Y con valores redondos, grilla tenue y tooltip al pasar el mouse.

export interface PuntoColumna {
  clave: string;
  etiqueta: string; // eje X (ej: "28/11")
  valor: number;
  detalle: string; // texto del tooltip (ej: "28/11/2026 · 3 ventas · Bs 145.00")
}

interface Props {
  datos: PuntoColumna[];
  alto?: number;
  formatoEje?: (valor: number) => string;
  descripcion: string; // para lectores de pantalla
}

const MARGEN = { arriba: 12, derecha: 8, abajo: 26, izquierda: 52 };

export function GraficoColumnas({ datos, alto = 240, formatoEje = String, descripcion }: Props) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [activo, setActivo] = useState<number | null>(null);

  const anchoUtil = Math.max(0, ancho - MARGEN.izquierda - MARGEN.derecha);
  const altoUtil = alto - MARGEN.arriba - MARGEN.abajo;
  const maximo = escalaRedonda(Math.max(0, ...datos.map((d) => d.valor)));
  const banda = datos.length ? anchoUtil / datos.length : 0;
  const grosor = Math.max(2, Math.min(24, banda * 0.6));
  const y = (v: number) => MARGEN.arriba + altoUtil - (maximo ? (v / maximo) * altoUtil : 0);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => maximo * f);
  // Mostrar como mucho ~10 etiquetas en el eje X para que no se encimen.
  const cadaN = Math.max(1, Math.ceil(datos.length / Math.max(1, Math.floor(anchoUtil / 56))));
  const punto = activo !== null ? datos[activo] : null;

  return (
    <div ref={ref} className="grafico" style={{ height: alto }}>
      {ancho > 0 && (
        <svg width={ancho} height={alto} role="img" aria-label={descripcion}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="grafico-grilla" x1={MARGEN.izquierda} x2={ancho - MARGEN.derecha} y1={y(t)} y2={y(t)} />
              <text className="grafico-eje" x={MARGEN.izquierda - 8} y={y(t)} dy="0.32em" textAnchor="end">{formatoEje(t)}</text>
            </g>
          ))}
          {datos.map((d, i) => {
            const centro = MARGEN.izquierda + banda * i + banda / 2;
            const altura = Math.max(0, y(0) - y(d.valor));
            return (
              <g key={d.clave}>
                {activo === i && <rect className="grafico-banda" x={centro - banda / 2} y={MARGEN.arriba} width={banda} height={altoUtil} />}
                {altura > 0 && <path className="grafico-columna" d={columnaRedondeada(centro - grosor / 2, y(d.valor), grosor, altura)} />}
                {i % cadaN === 0 && (
                  <text className="grafico-eje" x={centro} y={alto - 8} textAnchor="middle">{d.etiqueta}</text>
                )}
                {/* Zona de hover: toda la banda, más grande que la columna. */}
                <rect x={centro - banda / 2} y={MARGEN.arriba} width={banda} height={altoUtil} fill="transparent"
                  onMouseEnter={() => setActivo(i)} onMouseLeave={() => setActivo(null)} />
              </g>
            );
          })}
          <line className="grafico-base" x1={MARGEN.izquierda} x2={ancho - MARGEN.derecha} y1={y(0)} y2={y(0)} />
        </svg>
      )}
      {punto && activo !== null && (
        <div
          className="grafico-tooltip"
          role="status"
          style={{
            left: Math.min(Math.max(MARGEN.izquierda + banda * activo + banda / 2, 80), ancho - 80),
            top: Math.max(4, y(punto.valor) - 44),
          }}
        >
          {punto.detalle}
        </div>
      )}
    </div>
  );
}

// Columna con las esquinas superiores redondeadas (4 px) y la base recta.
function columnaRedondeada(x: number, y: number, ancho: number, alto: number) {
  const r = Math.min(4, ancho / 2, alto);
  return `M${x},${y + alto} V${y + r} Q${x},${y} ${x + r},${y} H${x + ancho - r} Q${x + ancho},${y} ${x + ancho},${y + r} V${y + alto} Z`;
}

// 1234 -> 1500 ; 87 -> 100 : el máximo del eje se redondea para que los valores sean limpios.
function escalaRedonda(maximo: number) {
  if (maximo <= 0) return 1;
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  const paso = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * potencia >= maximo) ?? 10;
  return paso * potencia;
}
