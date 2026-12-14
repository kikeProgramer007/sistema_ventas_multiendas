/** Círculo de porcentaje (Easy Pie Chart de Ace). */
export function PorcentajeCircular({ porcentaje, tamano = 46, grosor = 3, color = 'currentColor' }: { porcentaje: number; tamano?: number; grosor?: number; color?: string }) {
  const p = Math.max(0, Math.min(100, porcentaje));
  const r = (tamano - grosor) / 2;
  const largo = 2 * Math.PI * r;
  return (
    <div className="porcentaje-circular" style={{ width: tamano, height: tamano, lineHeight: `${tamano}px` }} role="img" aria-label={`${Math.round(p)} %`}>
      <svg width={tamano} height={tamano}>
        <circle cx={tamano / 2} cy={tamano / 2} r={r} fill="none" stroke="#e5e5e5" strokeWidth={grosor} />
        <circle
          cx={tamano / 2}
          cy={tamano / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={grosor}
          strokeDasharray={`${(p / 100) * largo} ${largo}`}
          transform={`rotate(-90 ${tamano / 2} ${tamano / 2})`}
          strokeLinecap="butt"
        />
      </svg>
      <span className="porcentaje-texto">
        {Math.round(p)}<small>%</small>
      </span>
    </div>
  );
}
