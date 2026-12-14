import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { ES_PUBLICO, PERMISO_REQUERIDO } from '../auth/auth.decorators.js';
import type { JwtPayload } from '../auth/auth.types.js';

// Guard global: toda ruta exige sesión salvo las marcadas con @Publico().
// En cada petición se vuelve a leer el usuario de la base, así un usuario
// desactivado o sin permiso pierde el acceso al instante (como en el sistema anterior).
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, targets)) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: unknown }>();
    const [tipo, token] = request.headers.authorization?.split(' ') ?? [];
    if (tipo !== 'Bearer' || !token) throw new UnauthorizedException('Inicia sesión');

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('La sesión expiró, vuelve a iniciar sesión');
    }

    const usuario = await this.auth.sesionDeToken(payload);
    if (!usuario) throw new UnauthorizedException('La sesión ya no es válida, vuelve a iniciar sesión');

    const permisos = this.reflector.getAllAndOverride<string[]>(PERMISO_REQUERIDO, targets);
    if (permisos?.length && !usuario.esAdmin && !permisos.some((p) => usuario.permisos.includes(p))) {
      throw new ForbiddenException('No tienes permiso para esta sección');
    }

    request.user = usuario;
    return true;
  }
}
