import { Injectable, Logger, ServiceUnavailableException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { compararVersiones, versionSistema } from '../../shared/utilidades/version.js';
import { SISTEMA, urlLicencias } from '../licencias/clave-publica.js';
import { esNube } from '../modalidad/modalidad.js';

const INTERVALO = 15 * 60_000;

/** Última versión publicada en el servicio de Bitsys (apilicencias.bitsys.com.bo). */
export interface VersionNueva {
  version: string;
  notas: string;
  /** true = corrige algo importante: el aviso no se puede ocultar. */
  obligatoria: boolean;
  publicadaEn: string | null;
  tamano: number;
  /** Enlace directo para descargar el instalador. */
  descarga: string;
}

export interface EstadoVersion {
  /** Versión instalada en esta PC servidor. */
  actual: string;
  /** Versión más nueva disponible (null si esta es la última o todavía no se pudo consultar). */
  nueva: VersionNueva | null;
  /** Última vez que se consultó con éxito (null = nunca, ej: sin internet). */
  revisadoEn: string | null;
}

@Injectable()
export class ActualizacionesService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Actualizaciones');
  private nueva: VersionNueva | null = null;
  private revisadoEn: Date | null = null;
  private temporizador?: NodeJS.Timeout;
  private pendiente?: Promise<EstadoVersion>;
  private detenido = false;
  private espera = 60_000;

  constructor(private readonly eventos: EventosGateway) {}

  onModuleInit() {
    if (process.env.ACTUALIZACIONES_AUTOMATICAS !== 'false' && !esNube()) this.programar(15_000);
  }

  onModuleDestroy() {
    this.detenido = true;
    clearTimeout(this.temporizador);
  }

  private programar(ms: number) {
    if (this.detenido) return;
    this.temporizador = setTimeout(() => void this.revisarEnSilencio(), ms);
    this.temporizador.unref();
  }

  estado(): EstadoVersion {
    const actual = versionSistema();
    const nueva = this.nueva && compararVersiones(this.nueva.version, actual) > 0 ? this.nueva : null;
    return { actual, nueva, revisadoEn: this.revisadoEn?.toISOString() ?? null };
  }

  /** Consulta ahora al servicio de Bitsys ("Buscar actualizaciones"). */
  revisar(): Promise<EstadoVersion> {
    // Si coinciden la búsqueda manual y el temporizador, compartir la petición.
    return (this.pendiente ??= this.consultar().finally(() => {
      this.pendiente = undefined;
    }));
  }

  private async consultar(): Promise<EstadoVersion> {
    const actual = versionSistema();
    const parametros = new URLSearchParams({ sistema: SISTEMA });
    if (/^\d+\.\d+\.\d+$/.test(actual)) parametros.set('actual', actual);

    let datos: (Partial<VersionNueva> & { version: string | null }) | null;
    try {
      const r = await fetch(`${urlLicencias()}/api/v1/versiones/ultima?${parametros}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      datos = (await r.json()) as typeof datos;
    } catch (error) {
      throw new ServiceUnavailableException({
        message: 'No se pudo consultar si hay versiones nuevas. Revisa la conexión a internet.',
        detalle: error instanceof Error ? error.message : String(error),
      });
    }

    const anterior = this.estado().nueva;
    this.revisadoEn = new Date();
    this.espera = 60_000;
    this.nueva = datos?.version
      ? {
          version: datos.version,
          notas: datos.notas ?? '',
          obligatoria: Boolean(datos.obligatoria),
          publicadaEn: datos.publicadaEn ?? null,
          tamano: datos.tamano ?? 0,
          descarga: datos.descarga ?? '',
        }
      : null;
    const estado = this.estado();
    if (JSON.stringify(anterior) !== JSON.stringify(estado.nueva)) {
      this.eventos.emitir('version:actualizada', {});
    }
    if (estado.nueva && anterior?.version !== estado.nueva.version) this.log.log(`Hay una versión nueva: ${estado.nueva.version} (instalada: ${actual})`);
    return estado;
  }

  private async revisarEnSilencio() {
    let demora = INTERVALO;
    try {
      await this.revisar();
    } catch {
      // Conservar el último aviso y reintentar a los 1, 2, 4, 8 y 15 minutos.
      demora = this.espera;
      this.espera = Math.min(INTERVALO, demora * 2);
    }
    // Desfasar las farmacias que arrancaron al mismo tiempo.
    this.programar(demora + Math.floor(Math.random() * 30_000));
  }
}
