/** Mini barras (sparkline de Ace) para dentro de un indicador. */
export function MiniBarras({ valores, titulos, alto = 32, color = '#fff' }: { valores: number[]; titulos?: string[]; alto?: number; color?: string }) {
  const maximo = Math.max(1, ...valores);
  const ancho = 5;
  const separacion = 2;
  return (
    <svg className="mini-barras" width={valores.length * (ancho + separacion)} height={alto} aria-hidden="true">
      {valores.map((v, i) => {
        const h = Math.max(2, Math.round((v / maximo) * alto));
        return (
          <rect key={i} x={i * (ancho + separacion)} y={alto - h} width={ancho} height={h} fill={color}>
            {titulos?.[i] && <title>{titulos[i]}</title>}
          </rect>
        );
      })}
    </svg>
  );
}
