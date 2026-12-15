export interface CodigoTarjeta {
  etiqueta: string;
  valor: string;
}

interface Props {
  /** Código de tienda (va primero, como COD). */
  codigo: string;
  /** Códigos del rubro: PROD (código de producto), OEM y REF. */
  codigos: CodigoTarjeta[];
  /** Marca o laboratorio (va al final). */
  fabricante?: string;
  /** Cuántas referencias mostrar antes de resumir con "+N" (sin límite en la ficha). */
  maxReferencias?: number;
}

// Códigos de la pieza como etiquetas, igual que en el sistema anterior: COD 0003 · PROD FJK-Q1 · OEM … · REF … · marca.
export function ChipsCodigos({ codigo, codigos, fabricante, maxReferencias = Infinity }: Props) {
  const refs = codigos.filter((c) => c.etiqueta === 'REF');
  const otros = codigos.filter((c) => c.etiqueta !== 'REF');
  const visibles = refs.slice(0, maxReferencias);
  const ocultas = refs.slice(maxReferencias);
  return (
    <div className="chips-codigos">
      <Chip etiqueta="COD" valor={codigo} />
      {otros.map((c) => (
        <Chip key={c.etiqueta + c.valor} {...c} />
      ))}
      {visibles.map((c) => (
        <Chip key={'REF' + c.valor} {...c} />
      ))}
      {ocultas.length > 0 && (
        <span className="chip-codigo chip-mas" title={ocultas.map((c) => c.valor).join(', ')}>
          +{ocultas.length} REF
        </span>
      )}
      {fabricante && (
        <span className="chip-codigo chip-marca" title="Marca">
          <i className="ace-icon fa fa-certificate" aria-hidden="true" /> {fabricante}
        </span>
      )}
    </div>
  );
}

function Chip({ etiqueta, valor }: CodigoTarjeta) {
  return (
    <span className={`chip-codigo chip-${etiqueta.toLowerCase()}`} title={`${etiqueta} ${valor}`}>
      <b>{etiqueta}</b> {valor}
    </span>
  );
}
