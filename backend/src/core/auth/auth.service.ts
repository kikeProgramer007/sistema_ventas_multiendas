import {TIENDA_ACTUAL} from '../../shared/constantes/tienda.js';
import { createHash } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../database/prisma.service.js';
import { verifyPassword } from '../../shared/utilidades/password.js';
import { LimiteIntentos } from './limite-intentos.js';
import type { JwtPayload, UsuarioSesion } from './auth.types.js';

@Injectable()
export class AuthService {
  private readonly limite = new LimiteIntentos();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(usuario: string, clave: string, ip = 'desconocida') {
    this.limite.verificar(ip, usuario);

    const encontrado = await this.prisma.usuario.findFirst({
      where: { usuario, activo: true, tiendas:{some:{tiendaId:TIENDA_ACTUAL}} },
    });
    // Mismo mensaje si no existe o si la clave falla: no revela qué usuarios existen.
    if (!encontrado || !(await verifyPassword(clave, encontrado.claveHash))) {
      this.limite.registrarFallo(ip, usuario);
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }

    this.limite.registrarExito(ip, usuario);
    const token = await this.firmarToken(encontrado.id, encontrado.claveHash);
    const sesion = await this.cargarSesion(encontrado.id);
    return { token, usuario: sesion };
  }

  /** Token de 12 h atado a la contraseña actual del usuario. */
  firmarToken(id: number, claveHash: string) {
    const payload: JwtPayload = { sub: id, k: huellaClave(claveHash) };
    return this.jwt.signAsync(payload);
  }

  /**
   * Valida un token ya verificado: el usuario debe seguir activo y con la misma contraseña
   * con la que inició sesión. Devuelve la sesión o null.
   */
  async sesionDeToken(payload: JwtPayload): Promise<UsuarioSesion | null> {
    const usuario = await this.prisma.usuario.findFirst({ where: { id: payload.sub, activo: true }, select: { claveHash: true } });
    if (!usuario || payload.k !== huellaClave(usuario.claveHash)) return null;
    return this.cargarSesion(payload.sub);
  }

  async cargarSesion(id: number): Promise<UsuarioSesion | null> {
    const usuario = await this.prisma.usuario.findFirst({
      where: { id, activo: true, tiendas:{some:{tiendaId:TIENDA_ACTUAL}} },
      include: { permisos: { include: { permiso: true } } },
    });
    if (!usuario) return null;
    return {
      id: usuario.id,
      nombre: usuario.nombre,
      usuario: usuario.usuario,
      esAdmin: usuario.esAdmin,
      permisos: usuario.permisos.map((p) => p.permiso.clave),
    };
  }
}

/** Primeros 16 caracteres del SHA-256 del hash guardado (no revela la contraseña). */
function huellaClave(claveHash: string) {
  return createHash('sha256').update(claveHash).digest('hex').slice(0, 16);
}
