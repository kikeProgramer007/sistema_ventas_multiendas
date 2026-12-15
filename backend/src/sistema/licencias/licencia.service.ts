import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { resolve } from 'node:path';
import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { AccesoService } from '../acceso/acceso.service.js';
import { versionSistema } from '../../shared/utilidades/version.js';
import { clavePublica, DIAS_PRUEBA, SISTEMA, urlLicencias } from './clave-publica.js';
import { modalidadCertificado, venceCertificado, verificarCertificado, type ContenidoCertificado } from './certificado.js';
import { codigoEquipo } from './equipo.js';

const DIA = 24 * 60 * 60 * 1000;

export interface EstadoLicencia {
  /** activada = con licencia vigente · prueba = dentro de los 30 días · vencida = terminó la prueba o la suscripción (sistema bloqueado) */
  estado: 'activada' | 'prueba' | 'vencida';
  /** PERPETUA = pago único (versión instalada) · SUSCRIPCION = plan mensual · null = sin activar. */
  modalidad: 'PERPETUA' | 'SUSCRIPCION' | null;
  plan: string | null;
  /** Hasta cuándo vale la activación (null = no vence). */
  vence: string | null;
  /** Días que faltan para que venza la suscripción (null = no vence). */
  diasParaVencer: number | null;
  /** Código de equipo de esta PC (para la activación manual por WhatsApp). */
  equipo: string;
  /** Con licencia: empresa a la que se vendió (informativo; el nombre del sistema se cambia en Configuración) y serial. */
  empresa: string | null;
  serial: string | null;
  activadaEn: string | null;
  /** En prueba: días que quedan y hasta cuándo. */
  diasRestantes: number;
  pruebaHasta: string | null;
  /** Por qué no está activada aunque haya una activación guardada (ej: copiada de otra PC). */
  aviso: string | null;
  version: string;
}

/** Lo que se guarda en licencia.json (C:\ProgramData\Farmacia: no se borra al desinstalar ni al actualizar). */
interface Guardado {
  pruebaDesde?: string;
  certificado?: string;
  /** Fecha más reciente vista por el sistema: si alguien atrasa el reloj, no se le devuelven días. */
  ultimaFecha?: string;
}

/** Cada cuánto se actualiza `ultimaFecha` en el archivo (evita escribir en cada consulta). */
const AVANCE_RELOJ = 60 * 60 * 1000;

@Injectable()
export class LicenciaService {
  private readonly log = new Logger('Licencia');
  private cache: { estado: EstadoLicencia; hasta: number } | null = null;
  private equipo: string | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly acceso: AccesoService,
  ) {}

  /** Estado actual (se recalcula cada minuto, o al activar). */
  async estado(): Promise<EstadoLicencia> {
    if (this.cache && Date.now() < this.cache.hasta) return this.cache.estado;
    const estado = await this.calcular();
    this.cache = { estado, hasta: Date.now() + 60_000 };
    return estado;
  }

  /** true = el sistema está bloqueado (terminó la prueba y no está activado). */
  async bloqueado(): Promise<boolean> {
    return (await this.estado()).estado === 'vencida';
  }

  invalidar() {
    this.cache = null;
  }

  // ───────────────────────── Activación ─────────────────────────

  /** Activación en línea: se consulta una sola vez al servicio de licencias de Bitsys. */
  async activar(serial: string): Promise<EstadoLicencia> {
    const equipo = await this.codigoEquipo();
    const { instalacion } = await this.acceso.identidad();
    const url = `${urlLicencias()}/api/v1/activar`;

    let respuesta: Response;
    try {
      respuesta = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sistema: SISTEMA, serial: serial.trim(), equipo, nombrePc: hostname(), instalacion, version: versionSistema() }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      this.log.warn(`No se pudo conectar con ${url}: ${error instanceof Error ? error.message : String(error)}`);
      throw new ServiceUnavailableException({
        message: 'No se pudo conectar con el servidor de licencias. Revisa la conexión a internet o usa la activación manual.',
        codigo: 'LICENCIA_SIN_CONEXION',
      });
    }

    const datos = (await respuesta.json().catch(() => null)) as { certificado?: string; message?: string | string[] } | null;
    if (!respuesta.ok || !datos?.certificado) {
      const mensaje = Array.isArray(datos?.message) ? datos.message.join('. ') : datos?.message;
      throw new BadRequestException({ message: mensaje || `El servidor de licencias respondió ${respuesta.status}.`, codigo: 'LICENCIA_RECHAZADA' });
    }
    return this.guardarActivacion(datos.certificado, equipo);
  }

  /** Plan B: código de activación que Bitsys genera con el código de equipo (enviado por WhatsApp). */
  async activarManual(codigo: string): Promise<EstadoLicencia> {
    return this.guardarActivacion(codigo.replace(/\s+/g, ''), await this.codigoEquipo());
  }

  private async guardarActivacion(certificado: string, equipo: string): Promise<EstadoLicencia> {
    const c = verificarCertificado(certificado, clavePublica());
    if (!c) throw new BadRequestException({ message: 'El código de activación no es válido. Cópialo completo, sin cambiar nada.', codigo: 'LICENCIA_INVALIDA' });
    if (c.sistema !== SISTEMA) throw new BadRequestException({ message: 'Ese código de activación es de otro sistema.', codigo: 'LICENCIA_INVALIDA' });
    if (c.instalacion) {
      if (c.instalacion !== (await this.acceso.identidad()).instalacion)
        throw new BadRequestException({ message: 'Ese código de activación es de otra instalación.', codigo: 'LICENCIA_OTRO_EQUIPO' });
    } else if (c.equipo !== equipo) {
      throw new BadRequestException({ message: `Ese código de activación es para otra computadora (${c.equipo}). El código de esta PC es ${equipo}.`, codigo: 'LICENCIA_OTRO_EQUIPO' });
    }
    const vence = venceCertificado(c);
    if (vence && vence.getTime() <= this.ahora(this.leer())) {
      throw new BadRequestException({ message: 'Ese código de activación ya venció. Pide uno nuevo.', codigo: 'LICENCIA_VENCIDA' });
    }
    this.escribir({ ...this.leer(), certificado });
    this.invalidar();
    this.log.log(`Sistema activado: ${c.empresa} (${c.serial})`);
    return this.estado();
  }

  // ───────────────────────── Cálculo del estado ─────────────────────────

  private async calcular(): Promise<EstadoLicencia> {
    const guardado = this.leer();
    if (!guardado.pruebaDesde) {
      guardado.pruebaDesde = new Date().toISOString();
      this.escribir(guardado);
    }

    let equipo = '';
    try {
      equipo = await this.codigoEquipo();
    } catch (error) {
      this.log.warn(`No se pudo leer el código de equipo: ${error instanceof Error ? error.message : String(error)}`);
    }

    const ahora = this.ahora(guardado);
    let aviso: string | null = null;
    if (guardado.certificado) {
      const c = verificarCertificado(guardado.certificado, clavePublica());
      if (c && c.sistema === SISTEMA && (await this.vinculado(c, equipo))) {
        const vence = venceCertificado(c);
        const base = {
          equipo: equipo || c.equipo,
          empresa: c.empresa,
          serial: c.serial,
          activadaEn: c.emitido,
          modalidad: modalidadCertificado(c),
          plan: c.plan ?? null,
          vence: vence?.toISOString() ?? null,
          diasParaVencer: vence ? Math.max(0, Math.ceil((vence.getTime() - ahora) / DIA)) : null,
          diasRestantes: 0,
          pruebaHasta: null,
          version: versionSistema(),
        };
        if (!vence || vence.getTime() > ahora) return { ...base, estado: 'activada', aviso: null };
        return {
          ...base,
          estado: 'vencida',
          aviso: `La suscripción venció el ${vence.toLocaleDateString('es-BO')}. Renueva el pago para seguir usando el sistema; tus datos están guardados.`,
        };
      }
      aviso = !c || c.sistema !== SISTEMA ? 'La activación guardada no es válida.' : 'La activación guardada es de otra computadora: hay que activar esta PC.';
    }

    // La prueba cuenta desde lo primero que haya: la fecha guardada o el primer usuario de la base
    // (así borrar licencia.json no reinicia los 30 días).
    const primerUsuario = await this.prisma.usuario.findFirst({ orderBy: { creadoEn: 'asc' }, select: { creadoEn: true } });
    const inicio = Math.min(new Date(guardado.pruebaDesde).getTime() || ahora, primerUsuario?.creadoEn.getTime() ?? ahora);
    const hasta = inicio + DIAS_PRUEBA * DIA;
    const diasRestantes = Math.max(0, Math.ceil((hasta - ahora) / DIA));
    return {
      estado: diasRestantes > 0 ? 'prueba' : 'vencida',
      modalidad: null,
      plan: null,
      vence: null,
      diasParaVencer: null,
      equipo,
      empresa: null,
      serial: null,
      activadaEn: null,
      diasRestantes,
      pruebaHasta: new Date(hasta).toISOString(),
      aviso,
      version: versionSistema(),
    };
  }

  /**
   * El certificado corresponde a esta instalación: por su identificador (suscripciones en la nube)
   * o por el código de equipo (versión instalada). Si (rara vez) no se pudo leer el equipo, se respeta
   * una activación con firma válida: no se bloquea a un negocio por eso.
   */
  private async vinculado(c: ContenidoCertificado, equipo: string) {
    if (c.instalacion) return c.instalacion === (await this.acceso.identidad()).instalacion;
    return c.equipo === equipo || equipo === '';
  }

  /** Hora actual, nunca anterior a la última vista (atrasar el reloj no devuelve días de prueba ni de suscripción). */
  private ahora(guardado: Guardado): number {
    const reloj = Date.now();
    const ultima = guardado.ultimaFecha ? new Date(guardado.ultimaFecha).getTime() || 0 : 0;
    if (reloj > ultima + AVANCE_RELOJ) {
      try {
        this.escribir({ ...this.leer(), ultimaFecha: new Date(reloj).toISOString() });
      } catch {
        this.log.warn(`No se pudo guardar la fecha en ${this.archivo()}`);
      }
    }
    return Math.max(reloj, ultima);
  }

  private async codigoEquipo(): Promise<string> {
    // Solo se guarda cuando se pudo leer: un error pasajero no cambia el código para siempre.
    this.equipo ??= await codigoEquipo();
    return this.equipo;
  }

  private archivo() {
    return resolve(process.env.LICENCIA_ARCHIVO || 'licencia.json');
  }

  private leer(): Guardado {
    try {
      return existsSync(this.archivo()) ? (JSON.parse(readFileSync(this.archivo(), 'utf8')) as Guardado) : {};
    } catch {
      this.log.warn(`No se pudo leer ${this.archivo()}`);
      return {};
    }
  }

  private escribir(g: Guardado) {
    writeFileSync(this.archivo(), JSON.stringify(g, null, 2), 'utf8');
  }
}
