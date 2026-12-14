import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Freno contra quien prueba contraseñas a la fuerza.
 *
 * Solo cuenta los intentos FALLIDOS (entrar bien no gasta intentos) y lleva
 * dos contadores:
 *  - por usuario + IP: 5 fallos en 15 min bloquean ese usuario desde esa PC.
 *  - por IP: 20 fallos en 15 min bloquean esa PC aunque cambie de usuario.
 * Un login correcto limpia el contador de ese usuario.
 *
 * Vive en memoria: con un solo servidor (PC del cliente o VPS) es suficiente,
 * y al reiniciar el servicio los contadores vuelven a cero.
 */
export interface OpcionesLimite {
  maxPorUsuario: number;
  maxPorIp: number;
  ventanaMs: number;
  bloqueoMs: number;
}

export const LIMITE_POR_DEFECTO: OpcionesLimite = {
  maxPorUsuario: 5,
  maxPorIp: 20,
  ventanaMs: 15 * 60_000,
  bloqueoMs: 5 * 60_000,
};

interface Registro {
  fallos: number;
  desde: number;
  bloqueadoHasta: number;
}

export class LimiteIntentos {
  private readonly registros = new Map<string, Registro>();

  constructor(
    private readonly opciones: OpcionesLimite = LIMITE_POR_DEFECTO,
    private readonly ahora: () => number = Date.now,
  ) {}

  /** Lanza 429 si esa IP o ese usuario están bloqueados. Llamar antes de validar la clave. */
  verificar(ip: string, usuario: string): void {
    const t = this.ahora();
    const espera = Math.max(
      this.restante(this.claveUsuario(ip, usuario), t),
      this.restante(this.claveIp(ip), t),
    );
    if (espera > 0) {
      const minutos = Math.ceil(espera / 60_000);
      throw new HttpException(
        `Demasiados intentos fallidos. Espera ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e intenta de nuevo.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  registrarFallo(ip: string, usuario: string): void {
    const t = this.ahora();
    this.sumar(this.claveUsuario(ip, usuario), this.opciones.maxPorUsuario, t);
    this.sumar(this.claveIp(ip), this.opciones.maxPorIp, t);
    this.limpiarViejos(t);
  }

  registrarExito(ip: string, usuario: string): void {
    this.registros.delete(this.claveUsuario(ip, usuario));
  }

  private sumar(clave: string, maximo: number, t: number) {
    let r = this.registros.get(clave);
    if (!r || t - r.desde > this.opciones.ventanaMs) {
      r = { fallos: 0, desde: t, bloqueadoHasta: 0 };
      this.registros.set(clave, r);
    }
    r.fallos += 1;
    if (r.fallos >= maximo) {
      r.bloqueadoHasta = t + this.opciones.bloqueoMs;
      r.fallos = 0;
      r.desde = t;
    }
  }

  private restante(clave: string, t: number): number {
    const r = this.registros.get(clave);
    return r ? Math.max(0, r.bloqueadoHasta - t) : 0;
  }

  /** Evita que el mapa crezca sin fin si alguien prueba miles de usuarios. */
  private limpiarViejos(t: number) {
    if (this.registros.size < 1000) return;
    for (const [clave, r] of this.registros) {
      if (t - r.desde > this.opciones.ventanaMs && r.bloqueadoHasta <= t) this.registros.delete(clave);
    }
  }

  private claveUsuario(ip: string, usuario: string) {
    return `u:${ip}|${usuario.trim().toLowerCase()}`;
  }

  private claveIp(ip: string) {
    return `ip:${ip}`;
  }
}
