import { TIENDA_ACTUAL } from '../../shared/constantes/tienda.js';
import { Injectable, ConflictException } from '@nestjs/common';
import type { RegistroTienda, OpcionesTienda } from './tienda.schemas.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { registrarCambio } from '../../core/auditoria/auditoria.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { hashPassword } from '../../shared/utilidades/password.js';
import { obtenerRubro } from '../../rubros/index.js';
import { perfil, perfiles } from '../rubros/perfil.js';

@Injectable()
export class TiendaService {
  constructor(private readonly db: PrismaService) {}
  async estado() {
    const activo = await perfil(this.db);
    return { perfil: activo, predeterminados: activo ? { ...perfiles[activo.rubro], diasCotizacion: 7 } : null };
  }
  registrar(d: RegistroTienda) {
    return registrarTienda(this.db, d);
  }
  async guardar(d: OpcionesTienda, usuario: UsuarioSesion) {
    await this.db.$transaction(async (tx) => {
      const { diasCotizacion, ...opciones } = d;
      const actual = await perfil(tx);
      if (!actual) throw new ConflictException('Tienda no registrada');
      const { admite } = obtenerRubro(actual.rubro);
      if (Object.entries(opciones).some(([codigo, habilitada]) => habilitada && !admite.includes(codigo as never)))
        throw new ConflictException('Opción incompatible con el rubro');
      if (diasCotizacion !== undefined) await tx.tienda.update({ where: { id: TIENDA_ACTUAL }, data: { diasCotizacion } });
      for (const [codigo, habilitada] of Object.entries(opciones)) {
        if (habilitada === undefined) continue;
        await tx.opcionTienda.upsert({
          where: { tiendaId_codigo: { tiendaId: TIENDA_ACTUAL, codigo } },
          create: { tiendaId: TIENDA_ACTUAL, codigo, habilitada },
          update: { habilitada },
        });
      }
      await registrarCambio(tx, usuario.id, 'OPCIONES_ACTUALIZADAS', d);
    });
    return this.estado();
  }
}

/**
 * Alta de la tienda y su administrador. La usan el registro desde la PC (versión instalada) y el
 * script crear-tienda (alta desde el panel de cuentas, versión en la nube).
 */
export async function registrarTienda(db: PrismaClient, d: RegistroTienda) {
  if (await db.usuario.count()) throw new ConflictException('La instalación ya está registrada');
  const claveHash = await hashPassword(d.clave);
  return db.$transaction(async (tx) => {
    if ((await tx.tienda.count()) || (await tx.usuario.count())) throw new ConflictException('Instalación registrada');
    const config = await tx.configuracion.findFirstOrThrow();
    await tx.tienda.create({
      data: {
        id: TIENDA_ACTUAL,
        rubro: d.rubro,
        nit: d.nit,
        configuracionId: config.id,
        opciones: { create: Object.entries(perfiles[d.rubro]).map(([codigo, habilitada]) => ({ codigo, habilitada })) },
      },
    });
    await tx.configuracion.update({
      where: { id: config.id },
      data: { nombre: d.tienda, direccion: d.direccion, telefono: d.telefono },
    });
    if (!(await tx.cliente.count())) await tx.cliente.create({ data: { nombre: 'Público general' } });
    const admin = await tx.usuario.create({
      data: { usuario: d.usuario, nombre: d.nombre, correo: '', claveHash, esAdmin: true },
    });
    await obtenerRubro(d.rubro).datosIniciales(tx);
    await registrarCambio(tx, admin.id, 'TIENDA_CREADA', { rubro: d.rubro });
    return { ok: true };
  });
}
