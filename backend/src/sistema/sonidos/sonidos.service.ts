import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit, PayloadTooLargeException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { bytesExcedidos } from '../../shared/utilidades/leer-archivo.js';
import { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { CAMPO_EVENTO, EVENTOS_SONIDO, NOMBRE_EVENTO, TIPOS_AUDIO, type EventoSonido } from './sonidos.eventos.js';
import { PREDETERMINADOS, generarWav } from './sonidos-predeterminados.js';
import type { ConfiguracionSonidosDto, SubirSonidoDto } from './sonidos.schemas.js';

type Asignaciones = Record<EventoSonido, number | null>;

@Injectable()
export class SonidosService implements OnModuleInit {
  private readonly logger = new Logger('Sonidos');

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
  ) {}

  /** La primera vez que arranca el sistema crea los sonidos predeterminados y se los asigna a cada evento. */
  async onModuleInit() {
    if (await this.prisma.configuracionSonidos.count()) return;
    await this.prisma.$transaction(async (tx) => {
      const asignados: Partial<Record<string, number>> = {};
      for (const p of PREDETERMINADOS) {
        const datos = generarWav(p.notas);
        const sonido = await tx.sonido.create({
          data: { nombre: p.nombre, tipo: TIPOS_AUDIO.wav, tamano: datos.length, datos: new Uint8Array(datos), predeterminado: true },
        });
        asignados[CAMPO_EVENTO[p.evento]] = sonido.id;
      }
      await tx.configuracionSonidos.create({ data: { activos: true, volumen: 70, ...asignados } });
    });
    this.logger.log('Sonidos predeterminados creados');
  }

  async configuracion() {
    const c = await this.registro();
    return { activos: c.activos, volumen: c.volumen, eventos: asignaciones(c) };
  }

  async guardarConfiguracion(dto: ConfiguracionSonidosDto) {
    // Cada sonido elegido tiene que existir.
    const ids = [...new Set(Object.values(dto.eventos).filter((id): id is number => id !== null))];
    const existentes = await this.prisma.sonido.count({ where: { id: { in: ids } } });
    if (existentes !== ids.length) {
      throw new BadRequestException('Uno de los sonidos elegidos ya no existe. Actualiza la pantalla y vuelve a elegir.');
    }
    const actual = await this.registro();
    const datos = { activos: dto.activos, volumen: dto.volumen, ...columnas(dto.eventos) };
    await this.prisma.configuracionSonidos.update({ where: { id: actual.id }, data: datos });
    this.avisarCambio();
    return this.configuracion();
  }

  /** Sonidos disponibles (sin el audio) y a qué eventos están asignados. */
  async listar() {
    const [sonidos, config] = await Promise.all([
      this.prisma.sonido.findMany({
        orderBy: [{ predeterminado: 'desc' }, { nombre: 'asc' }],
        select: { id: true, nombre: true, tipo: true, tamano: true, predeterminado: true, creadoEn: true },
      }),
      this.registro(),
    ]);
    const asignado = asignaciones(config);
    return sonidos.map((s) => ({
      ...s,
      creadoEn: s.creadoEn.toISOString(),
      eventos: EVENTOS_SONIDO.filter((e) => asignado[e] === s.id),
    }));
  }

  async subir(dto: SubirSonidoDto, cuerpo: unknown) {
    const excedido = bytesExcedidos(cuerpo);
    if (excedido !== null) {
      throw new PayloadTooLargeException(`El archivo pesa ${(excedido / 1_048_576).toFixed(1)} MB. El máximo es 2 MB: usa un sonido corto.`);
    }
    if (!Buffer.isBuffer(cuerpo) || cuerpo.length === 0) throw new BadRequestException('Elige un archivo de audio MP3 o WAV.');
    const tipo = tipoDeAudio(cuerpo);
    if (!tipo) throw new BadRequestException('El archivo no es un audio MP3 ni WAV válido.');

    const sonido = await this.prisma.sonido.create({
      data: { nombre: dto.nombre, tipo, tamano: cuerpo.length, datos: new Uint8Array(cuerpo) },
      select: { id: true, nombre: true, tipo: true, tamano: true, predeterminado: true, creadoEn: true },
    });
    this.avisarCambio();
    return { ...sonido, creadoEn: sonido.creadoEn.toISOString(), eventos: [] as EventoSonido[] };
  }

  async audio(id: number) {
    const sonido = await this.prisma.sonido.findUnique({ where: { id }, select: { tipo: true, datos: true } });
    if (!sonido) throw new NotFoundException('Sonido no encontrado');
    return { tipo: sonido.tipo, datos: Buffer.from(sonido.datos) };
  }

  /** No se puede eliminar un sonido que esté asignado a algún evento. */
  async eliminar(id: number) {
    const sonido = await this.prisma.sonido.findUnique({ where: { id }, select: { id: true, nombre: true } });
    if (!sonido) throw new NotFoundException('Sonido no encontrado');

    const asignado = asignaciones(await this.registro());
    const enUso = EVENTOS_SONIDO.filter((e) => asignado[e] === id);
    if (enUso.length) {
      const lista = enUso.map((e) => `"${NOMBRE_EVENTO[e]}"`).join(', ');
      throw new ConflictException({
        message:
          `No se puede eliminar "${sonido.nombre}" porque está asignado ${enUso.length === 1 ? 'al evento' : 'a los eventos'} ${lista}. ` +
          'Elige otro sonido para ' + (enUso.length === 1 ? 'ese evento' : 'esos eventos') + ', guarda y vuelve a intentarlo.',
        codigo: 'SONIDO_EN_USO',
        eventos: enUso,
      });
    }
    await this.prisma.sonido.delete({ where: { id } });
    this.avisarCambio();
    return { id };
  }

  /** El único registro de configuración (se crea si falta). */
  private async registro() {
    return (
      (await this.prisma.configuracionSonidos.findFirst({ orderBy: { id: 'asc' } })) ??
      (await this.prisma.configuracionSonidos.create({ data: {} }))
    );
  }

  // Las demás pantallas abiertas recargan la configuración y aplican los cambios al instante.
  private avisarCambio() {
    this.eventos.emitir('sonidos:actualizados', {});
  }
}

function asignaciones(c: Record<(typeof CAMPO_EVENTO)[EventoSonido], number | null>): Asignaciones {
  return Object.fromEntries(EVENTOS_SONIDO.map((e) => [e, c[CAMPO_EVENTO[e]]])) as Asignaciones;
}

function columnas(eventos: Asignaciones) {
  return Object.fromEntries(EVENTOS_SONIDO.map((e) => [CAMPO_EVENTO[e], eventos[e]])) as Record<(typeof CAMPO_EVENTO)[EventoSonido], number | null>;
}

/** Reconoce el formato por su contenido (no por el nombre del archivo). */
function tipoDeAudio(b: Buffer): string | null {
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE') return TIPOS_AUDIO.wav;
  if (b.length > 3 && b.toString('ascii', 0, 3) === 'ID3') return TIPOS_AUDIO.mp3; // MP3 con etiquetas
  if (b.length > 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return TIPOS_AUDIO.mp3; // MP3 sin etiquetas (frame)
  return null;
}
