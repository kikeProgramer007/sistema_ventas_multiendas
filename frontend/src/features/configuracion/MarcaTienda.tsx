import { useEffect, useState } from 'react';
import { useMarca } from './hooks';
import { aplicarIconoPestana } from './iconoPestana';

/** Logo de Configuración. Si no hay imagen, o no carga, un icono genérico de tienda. */
export function MarcaTienda({ logo, className }: { logo?: string | null; className?: string }) {
  const [fallo, setFallo] = useState(false);
  useEffect(() => setFallo(false), [logo]);
  if (logo && !fallo) {
    return <img className={className} src={logo} alt="" onError={() => setFallo(true)} />;
  }
  return <i className="fa fa-building-o" aria-hidden="true" />;
}

/** Actualiza el icono de la pestaña con el logo de la tienda. */
export function IconoPestana() {
  const { data } = useMarca();
  useEffect(() => {
    aplicarIconoPestana(data?.logo);
  }, [data?.logo]);
  return null;
}
