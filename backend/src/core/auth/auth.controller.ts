import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Ip, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { AuthService } from './auth.service.js';
import { UsuariosService } from '../../sistema/usuarios/usuarios.service.js';
import { cambiarMiClaveSchema, type CambiarMiClaveDto } from '../../sistema/usuarios/usuarios.schemas.js';
import { Publico, UsuarioActual } from './auth.decorators.js';
import { SinLicencia } from '../../sistema/licencias/licencia.decorators.js';
import type { UsuarioSesion } from './auth.types.js';

const loginSchema = z.object({
  usuario: z.string({ error: 'Ingresa tu usuario' }).trim().min(1, 'Ingresa tu usuario').max(50),
  clave: z.string({ error: 'Ingresa tu contraseña' }).min(1, 'Ingresa tu contraseña').max(200),
});
type LoginDto = z.infer<typeof loginSchema>;

@ApiTags('auth')
@ApiBearerAuth()
@SinLicencia() // iniciar sesión y cambiar la clave funcionan aunque haya terminado la prueba
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly usuarios: UsuariosService,
  ) {}

  // POST /api/auth/login  { "usuario": "admin", "clave": "..." }
  @Publico()
  @Post('login')
  @HttpCode(200)
  login(@Body({ schema: loginSchema }) body: LoginDto, @Ip() ip: string) {
    return this.auth.login(body.usuario, body.clave, ip);
  }

  // GET /api/auth/me  (con header Authorization: Bearer <token>)
  @Get('me')
  me(@UsuarioActual() usuario: UsuarioSesion) {
    return usuario;
  }

  // PATCH /api/auth/clave  { "actual": "...", "nueva": "..." }
  @Patch('clave')
  async cambiarMiClave(@UsuarioActual() usuario: UsuarioSesion, @Body({ schema: cambiarMiClaveSchema }) dto: CambiarMiClaveDto) {
    // Las demás sesiones de este usuario se cierran; esta sigue con un token nuevo.
    const claveHash = await this.usuarios.cambiarMiClave(usuario.id, dto);
    return { ok: true, token: await this.auth.firmarToken(usuario.id, claveHash) };
  }
}
