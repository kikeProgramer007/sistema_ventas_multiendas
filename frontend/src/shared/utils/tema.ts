import { useState } from 'react';

// Modo claro / oscuro. Se guarda en esta PC y se aplica con la clase "modo-oscuro" en <html>
// (así también alcanza a los modales, los avisos de SweetAlert y el login).
export type Tema = 'claro' | 'oscuro';

const CLAVE = 'farmacia.tema';

export function temaGuardado(): Tema {
  try {
    const valor = localStorage.getItem(CLAVE);
    if (valor === 'claro' || valor === 'oscuro') return valor;
  } catch {
    /* sin almacenamiento */
  }
  return 'claro';
}

export function aplicarTema(tema: Tema) {
  document.documentElement.classList.toggle('modo-oscuro', tema === 'oscuro');
}

export function useTema() {
  const [tema, setTema] = useState<Tema>(temaGuardado);
  const cambiar = (nuevo: Tema) => {
    setTema(nuevo);
    aplicarTema(nuevo);
    try {
      localStorage.setItem(CLAVE, nuevo);
    } catch {
      /* sin almacenamiento */
    }
  };
  const alternar = () => cambiar(tema === 'oscuro' ? 'claro' : 'oscuro');
  return { tema, cambiar, alternar };
}
