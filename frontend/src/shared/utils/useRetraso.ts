import { useEffect, useState } from 'react';

/**
 * true recién cuando `activo` lleva `ms` milisegundos encendido.
 * Evita que un indicador de carga "parpadee" en respuestas rápidas (ej: al escribir en un buscador).
 */
export function useRetraso(activo: boolean, ms = 350): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!activo) return;
    const t = setTimeout(() => setVisible(true), ms);
    return () => {
      clearTimeout(t);
      setVisible(false);
    };
  }, [activo, ms]);
  return activo && visible;
}
