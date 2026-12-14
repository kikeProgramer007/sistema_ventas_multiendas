import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { hashPassword, verifyPassword } from '../../shared/utilidades/password.js';
import { ordenListado, paginar, type Direccion } from '../../shared/utilidades/paginacion.js';
import type { CambiarMiClaveDto, CrearUsuarioDto, EditarUsuarioDto, ExportarUsuariosQuery, ListadoUsuariosQuery } from './usuarios.schemas.js';
import { MAXIMO_FILAS, filtro, type Exportable, type FiltroAplicado } from '../../shared/exportacion/exportacion.types.js';

/** Columnas por las que se puede ordenar el listado (?orden=…&dir=asc|desc). */
const ORDEN_USUARIOS: Record<string, (d: Direccion) => Prisma.UsuarioOrderByWithRelationInput> = {
  nombre: (d) => ({ nombre: d }),
  correo: (d) => ({ correo: d }),
  rol: (d) => ({ esAdmin: d }),
};

// Nunca se devuelve la clave: solo estos campos.
const seleccion = {
  id: true,
  nombre: true,
  correo: true,
  usuario: true,
  esAdmin: true,
  creadoEn: true,
  permisos: { select: { permiso: { select: { clave: true } } } },
} satisfies Prisma.UsuarioSelect;

type UsuarioDb = Prisma.UsuarioGetPayload<{ select: typeof seleccion }>;

@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  listarPermisos() {
    return this.prisma.permiso.findMany({ orderBy: { id: 'asc' }, select: { clave: true, nombre: true } });
  }

  /** Condiciones del listado (las mismas para la pantalla y para exportar). */
  private filtroListado(query: Omit<ListadoUsuariosQuery, 'pagina' | 'porPagina'>): Prisma.UsuarioWhereInput {
    const condiciones: Prisma.UsuarioWhereInput[] = [{ activo: true }];
    if (query.q) {
      condiciones.push({ OR: [{ nombre: { contains: query.q } }, { usuario: { contains: query.q } }, { correo: { contains: query.q } }] });
    }
    if (query.rol) condiciones.push({ esAdmin: query.rol === 'administrador' });
    // El administrador tiene todos los permisos aunque no estén asignados uno por uno.
    if (query.permisos.length) condiciones.push({ OR: [{ esAdmin: true }, { permisos: { some: { permiso: { clave: { in: query.permisos } } } } }] });
    return { AND: condiciones };
  }

  /** Usuarios con los filtros, listos para PDF o Excel. */
  async exportar(query: ExportarUsuariosQuery): Promise<Exportable> {
    const [usuarios, permisos] = await Promise.all([
      this.prisma.usuario.findMany({ where: this.filtroListado(query), select: seleccion, orderBy: ordenListado(query, ORDEN_USUARIOS, [{ esAdmin: 'desc' }, { nombre: 'asc' }]), take: MAXIMO_FILAS + 1 }),
      this.listarPermisos(),
    ]);
    const nombrePermiso = new Map(permisos.map((p) => [p.clave, p.nombre]));
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Rol', query.rol === 'administrador' ? 'Administrador' : query.rol === 'usuario' ? 'Usuario' : null);
    filtro(filtros, 'Con acceso a', query.permisos.map((p) => nombrePermiso.get(p) ?? p).join(', '));
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    const lista = usuarios.slice(0, MAXIMO_FILAS).map(formatear);
    return {
      titulo: 'Usuarios',
      archivo: 'usuarios',
      horizontal: true,
      filtros,
      columnas: [
        { titulo: 'Nombre', ancho: 24 },
        { titulo: 'Usuario', ancho: 14 },
        { titulo: 'Correo', ancho: 26 },
        { titulo: 'Rol', ancho: 13 },
        { titulo: 'Permisos', ancho: 50 },
        { titulo: 'Creado', ancho: 11, tipo: 'fecha' },
      ],
      filas: lista.map((u) => [
        u.nombre,
        u.usuario,
        u.correo || '—',
        u.esAdmin ? 'Administrador' : 'Usuario',
        u.esAdmin ? 'Todos' : u.permisos.map((p) => nombrePermiso.get(p) ?? p).join(', ') || '—',
        u.creadoEn,
      ]),
      recortado: usuarios.length > MAXIMO_FILAS,
    };
  }

  async listar(query: ListadoUsuariosQuery) {
    const where = this.filtroListado(query);
    const [usuarios, total] = await this.prisma.$transaction([
      this.prisma.usuario.findMany({
        where,
        select: seleccion,
        orderBy: ordenListado(query, ORDEN_USUARIOS, [{ esAdmin: 'desc' }, { nombre: 'asc' }]),
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.usuario.count({ where }),
    ]);
    return paginar(usuarios.map(formatear), total, query);
  }

  async crear(dto: CrearUsuarioDto) {
    await this.validarUsuarioLibre(dto.usuario);
    const permisoIds = await this.idsDePermisos(dto.esAdmin ? [] : dto.permisos);
    const usuario = await this.prisma.usuario.create({
      data: {
        nombre: dto.nombre,
        correo: dto.correo,
        usuario: dto.usuario,
        esAdmin: dto.esAdmin,
        claveHash: await hashPassword(dto.clave),
        permisos: { create: permisoIds.map((permisoId) => ({ permisoId })) },
      },
      select: seleccion,
    });
    return formatear(usuario);
  }

  async editar(id: number, dto: EditarUsuarioDto, idActual: number) {
    const existente = await this.buscarActivo(id);
    await this.validarUsuarioLibre(dto.usuario, id);
    if (existente.esAdmin && !dto.esAdmin) {
      if (id === idActual) throw new BadRequestException('No puedes quitarte a ti mismo el rol de administrador.');
      await this.validarQueNoEsElUltimoAdmin();
    }
    const permisoIds = await this.idsDePermisos(dto.esAdmin ? [] : dto.permisos);
    // Se reemplazan todos los permisos en una sola transacción.
    const usuario = await this.prisma.$transaction(async (tx) => {
      await tx.usuarioPermiso.deleteMany({ where: { usuarioId: id } });
      return tx.usuario.update({
        where: { id },
        data: {
          nombre: dto.nombre,
          correo: dto.correo,
          usuario: dto.usuario,
          esAdmin: dto.esAdmin,
          permisos: { create: permisoIds.map((permisoId) => ({ permisoId })) },
        },
        select: seleccion,
      });
    });
    return formatear(usuario);
  }

  async restablecerClave(id: number, clave: string) {
    await this.buscarActivo(id);
    await this.prisma.usuario.update({ where: { id }, data: { claveHash: await hashPassword(clave) } });
    return { ok: true };
  }

  /** Cambia la propia contraseña. Devuelve el hash nuevo (para firmar la sesión nueva). */
  async cambiarMiClave(id: number, dto: CambiarMiClaveDto): Promise<string> {
    const usuario = await this.buscarActivo(id);
    if (!(await verifyPassword(dto.actual, usuario.claveHash))) {
      throw new BadRequestException({
        message: 'La contraseña actual no es correcta',
        errores: [{ campo: 'actual', mensaje: 'La contraseña actual no es correcta' }],
      });
    }
    const claveHash = await hashPassword(dto.nueva);
    await this.prisma.usuario.update({ where: { id }, data: { claveHash } });
    return claveHash;
  }

  async desactivar(id: number, idActual: number) {
    if (id === idActual) throw new BadRequestException('No puedes desactivar tu propio usuario.');
    const usuario = await this.buscarActivo(id);
    if (usuario.esAdmin) await this.validarQueNoEsElUltimoAdmin();
    // Borrado lógico: sus ventas anteriores siguen mostrando quién las hizo.
    await this.prisma.usuario.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActivo(id: number) {
    const usuario = await this.prisma.usuario.findFirst({ where: { id, activo: true } });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    return usuario;
  }

  private async validarUsuarioLibre(usuario: string, idActual?: number) {
    const existente = await this.prisma.usuario.findUnique({ where: { usuario } });
    if (existente && existente.id !== idActual) {
      throw new ConflictException({
        message: existente.activo ? 'Ese nombre de usuario ya existe' : 'Ese nombre de usuario pertenece a un usuario desactivado',
        errores: [{ campo: 'usuario', mensaje: 'Ya está en uso' }],
      });
    }
  }

  private async validarQueNoEsElUltimoAdmin() {
    const admins = await this.prisma.usuario.count({ where: { esAdmin: true, activo: true } });
    if (admins <= 1) throw new BadRequestException('Debe quedar al menos un administrador activo.');
  }

  private async idsDePermisos(claves: string[]): Promise<number[]> {
    if (claves.length === 0) return [];
    const permisos = await this.prisma.permiso.findMany({ where: { clave: { in: [...new Set(claves)] } } });
    if (permisos.length !== new Set(claves).size) throw new BadRequestException('Hay permisos que no existen.');
    return permisos.map((p) => p.id);
  }
}

function formatear({ permisos, ...usuario }: UsuarioDb) {
  return { ...usuario, permisos: permisos.map((p) => p.permiso.clave) };
}
