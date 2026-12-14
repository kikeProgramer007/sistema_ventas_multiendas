import { Injectable, Logger, NotFoundException, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { PrismaService } from '../../core/database/prisma.service.js';

const CADA_HORA = 60 * 60 * 1000;
const PATRON = /^farmacia_(\d{4}-\d{2}-\d{2})_(\d{6})\.db$/;

/**
 * Respaldo de la base SQLite.
 *
 * - Automático: al iniciar y luego cada hora revisa si ya existe el respaldo de hoy; si no, lo crea.
 * - Usa `VACUUM INTO`: copia consistente aunque haya ventas en curso (no hay que apagar nada).
 * - Conserva los últimos RESPALDOS_CONSERVAR (30 por defecto) y borra los más viejos.
 * - Carpeta: RESPALDOS_DIR (por defecto backend/respaldos).
 *
 * Para restaurar: detener el servicio, copiar el respaldo sobre farmacia.db y volver a iniciar.
 */
@Injectable()
export class RespaldosService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Respaldos');
  private readonly carpeta = resolve(process.env.RESPALDOS_DIR ?? 'respaldos');
  private readonly conservar = Number(process.env.RESPALDOS_CONSERVAR ?? 30);
  private temporizador?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    if (process.env.RESPALDOS_AUTOMATICOS === 'false') return;
    void this.respaldoDiario();
    this.temporizador = setInterval(() => void this.respaldoDiario(), CADA_HORA);
    this.temporizador.unref();
  }

  onModuleDestroy() {
    if (this.temporizador) clearInterval(this.temporizador);
  }

  listar() {
    if (!existsSync(this.carpeta)) return [];
    return readdirSync(this.carpeta)
      .filter((n) => PATRON.test(n))
      .map((nombre) => {
        const info = statSync(join(this.carpeta, nombre));
        return { nombre, tamano: info.size, fecha: info.mtime.toISOString() };
      })
      .sort((a, b) => b.nombre.localeCompare(a.nombre));
  }

  async crear() {
    mkdirSync(this.carpeta, { recursive: true });
    const ahora = new Date();
    const dia = ahora.toLocaleDateString('en-CA');
    const hora = ahora.toTimeString().slice(0, 8).replaceAll(':', '');
    const nombre = `farmacia_${dia}_${hora}.db`;
    const destino = join(this.carpeta, nombre);
    // Ruta con barras normales y comillas escapadas (SQLite acepta "/" también en Windows).
    await this.prisma.$executeRawUnsafe(`VACUUM INTO '${destino.replaceAll('\\', '/').replaceAll("'", "''")}'`);
    this.limpiarViejos();
    this.logger.log(`Respaldo creado: ${nombre}`);
    return this.listar().find((r) => r.nombre === nombre)!;
  }

  /** Ruta del archivo para descargarlo (solo nombres válidos: evita salir de la carpeta). */
  ruta(nombre: string) {
    const limpio = basename(nombre);
    const ruta = join(this.carpeta, limpio);
    if (!PATRON.test(limpio) || !existsSync(ruta)) throw new NotFoundException('Respaldo no encontrado');
    return ruta;
  }

  private async respaldoDiario() {
    try {
      const hoy = new Date().toLocaleDateString('en-CA');
      if (!this.listar().some((r) => r.nombre.startsWith(`farmacia_${hoy}_`))) await this.crear();
    } catch (error) {
      this.logger.error(`No se pudo crear el respaldo automático: ${String(error)}`);
    }
  }

  private limpiarViejos() {
    for (const r of this.listar().slice(this.conservar)) unlinkSync(join(this.carpeta, r.nombre));
  }
}
