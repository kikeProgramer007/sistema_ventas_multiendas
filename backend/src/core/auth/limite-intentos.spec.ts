import { HttpException } from '@nestjs/common';
import { LimiteIntentos } from './limite-intentos.js';

function crear() {
  let t = 0;
  const reloj = { avanzar: (ms: number) => (t += ms) };
  const limite = new LimiteIntentos(
    { maxPorUsuario: 3, maxPorIp: 5, ventanaMs: 10_000, bloqueoMs: 60_000 },
    () => t,
  );
  return { limite, reloj };
}

describe('LimiteIntentos', () => {
  it('bloquea al usuario después del máximo de fallos', () => {
    const { limite } = crear();
    for (let i = 0; i < 3; i++) {
      limite.verificar('1.1.1.1', 'ana');
      limite.registrarFallo('1.1.1.1', 'ana');
    }
    expect(() => limite.verificar('1.1.1.1', 'ana')).toThrow(HttpException);
    // Otro usuario desde la misma PC aún puede entrar
    expect(() => limite.verificar('1.1.1.1', 'luis')).not.toThrow();
  });

  it('responde 429 con los minutos de espera', () => {
    const { limite } = crear();
    for (let i = 0; i < 3; i++) limite.registrarFallo('1.1.1.1', 'ana');
    try {
      limite.verificar('1.1.1.1', 'ana');
      expect.unreachable();
    } catch (e) {
      expect((e as HttpException).getStatus()).toBe(429);
      expect((e as HttpException).message).toContain('1 minuto');
    }
  });

  it('desbloquea cuando pasa el tiempo de bloqueo', () => {
    const { limite, reloj } = crear();
    for (let i = 0; i < 3; i++) limite.registrarFallo('1.1.1.1', 'ana');
    reloj.avanzar(60_001);
    expect(() => limite.verificar('1.1.1.1', 'ana')).not.toThrow();
  });

  it('un login correcto reinicia el contador del usuario', () => {
    const { limite } = crear();
    limite.registrarFallo('1.1.1.1', 'ana');
    limite.registrarFallo('1.1.1.1', 'ana');
    limite.registrarExito('1.1.1.1', 'ana');
    limite.registrarFallo('1.1.1.1', 'ana');
    expect(() => limite.verificar('1.1.1.1', 'ana')).not.toThrow();
  });

  it('los fallos viejos fuera de la ventana no cuentan', () => {
    const { limite, reloj } = crear();
    limite.registrarFallo('1.1.1.1', 'ana');
    limite.registrarFallo('1.1.1.1', 'ana');
    reloj.avanzar(10_001);
    limite.registrarFallo('1.1.1.1', 'ana');
    expect(() => limite.verificar('1.1.1.1', 'ana')).not.toThrow();
  });

  it('bloquea la IP si prueba muchos usuarios distintos', () => {
    const { limite } = crear();
    for (const u of ['a', 'b', 'c', 'd', 'e']) limite.registrarFallo('2.2.2.2', u);
    expect(() => limite.verificar('2.2.2.2', 'otro')).toThrow(HttpException);
    expect(() => limite.verificar('3.3.3.3', 'otro')).not.toThrow();
  });

  it('no distingue mayúsculas ni espacios en el usuario', () => {
    const { limite } = crear();
    limite.registrarFallo('1.1.1.1', 'Ana');
    limite.registrarFallo('1.1.1.1', ' ana ');
    limite.registrarFallo('1.1.1.1', 'ANA');
    expect(() => limite.verificar('1.1.1.1', 'ana')).toThrow(HttpException);
  });
});
