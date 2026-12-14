// Barra horizontal dentro de una celda de tabla: compara valores sin un gráfico aparte.
export function BarraDato({ valor, maximo, texto }: { valor: number; maximo: number; texto: string }) {
  const porcentaje = maximo > 0 ? Math.max(1, (valor / maximo) * 100) : 0;
  return (
    <div className="barra-dato">
      <span className="barra-dato-pista" aria-hidden="true">
        <span className="barra-dato-relleno" style={{ width: `${porcentaje}%` }} />
      </span>
      <span className="barra-dato-texto">{texto}</span>
    </div>
  );
}
