import type { EventoSonido } from './sonidos.eventos.js';

// Sonidos que trae el sistema: se generan como WAV (tonos simples), sin archivos externos.
// Cada nota: frecuencia (Hz), duración (ms) y silencio posterior (ms). "caida" = sonido de campana.
interface Nota {
  hz: number;
  ms: number;
  pausa?: number;
  caida?: boolean;
}

export const PREDETERMINADOS: { evento: EventoSonido; nombre: string; notas: Nota[] }[] = [
  { evento: 'venta', nombre: 'Bip de lector', notas: [{ hz: 1760, ms: 90 }] },
  { evento: 'exito', nombre: 'Éxito', notas: [{ hz: 1047, ms: 80, pausa: 20 }, { hz: 1319, ms: 80, pausa: 20 }, { hz: 1568, ms: 170 }] },
  { evento: 'error', nombre: 'Error grave', notas: [{ hz: 330, ms: 160, pausa: 60 }, { hz: 220, ms: 280 }] },
  { evento: 'notificacion', nombre: 'Campanita', notas: [{ hz: 880, ms: 220, caida: true }, { hz: 1320, ms: 380, caida: true }] },
  { evento: 'advertencia', nombre: 'Doble aviso', notas: [{ hz: 988, ms: 120, pausa: 80 }, { hz: 988, ms: 120 }] },
];

const MUESTRAS_POR_SEGUNDO = 22_050;

/** WAV PCM de 16 bits, mono. */
export function generarWav(notas: Nota[]): Buffer {
  const muestras: number[] = [];
  for (const nota of notas) {
    const total = Math.round((MUESTRAS_POR_SEGUNDO * nota.ms) / 1000);
    const borde = Math.min(Math.round(MUESTRAS_POR_SEGUNDO * 0.008), Math.floor(total / 2)); // evita "clics"
    for (let i = 0; i < total; i++) {
      const t = i / MUESTRAS_POR_SEGUNDO;
      let envolvente = Math.min(1, i / borde, (total - i) / borde);
      if (nota.caida) envolvente *= Math.exp((-4 * i) / total);
      // Tono con un armónico suave para que se escuche bien en parlantes chicos.
      const onda = Math.sin(2 * Math.PI * nota.hz * t) * 0.8 + Math.sin(4 * Math.PI * nota.hz * t) * 0.2;
      muestras.push(onda * envolvente * 0.6);
    }
    for (let i = 0; i < Math.round((MUESTRAS_POR_SEGUNDO * (nota.pausa ?? 0)) / 1000); i++) muestras.push(0);
  }

  const datos = muestras.length * 2;
  const wav = Buffer.alloc(44 + datos);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + datos, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16); // tamaño del bloque fmt
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(MUESTRAS_POR_SEGUNDO, 24);
  wav.writeUInt32LE(MUESTRAS_POR_SEGUNDO * 2, 28); // bytes por segundo
  wav.writeUInt16LE(2, 32); // bytes por muestra
  wav.writeUInt16LE(16, 34); // bits por muestra
  wav.write('data', 36);
  wav.writeUInt32LE(datos, 40);
  muestras.forEach((m, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, m)) * 32_767), 44 + i * 2));
  return wav;
}
