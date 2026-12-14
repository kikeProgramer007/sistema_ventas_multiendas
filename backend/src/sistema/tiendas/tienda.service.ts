import { TIENDA_ACTUAL } from '../../shared/constantes/tienda.js';
import { Injectable, ConflictException } from '@nestjs/common';
import type { RegistroTienda, OpcionesTienda } from './tienda.schemas.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { registrarCambio } from '../../core/auditoria/auditoria.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { hashPassword } from '../../shared/utilidades/password.js';
import { SERVICIOS } from '../../rubros/farmacia/servicios-iniciales.js';
import { perfil, perfiles } from '../rubros/perfil.js';

@Injectable()
export class TiendaService {
  constructor(private readonly db: PrismaService) {}
  async estado() {
    const activo = await perfil(this.db);
    return { perfil: activo, predeterminados: activo ? { ...perfiles[activo.rubro], diasCotizacion: 7 } : null };
  }
  async registrar(d: RegistroTienda) {
    if (await this.db.usuario.count()) throw new ConflictException('La instalación ya está registrada');
    const claveHash = await hashPassword(d.clave);
    return this.db.$transaction(async (tx) => {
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
      if (d.rubro === 'FARMACIA')
        await tx.servicio.createMany({ data: SERVICIOS.map((s) => ({ ...s, precioCentavos: 0 })) });
      else {
        await tx.presentacion.create({ data: { nombre: 'Pieza', nombreCorto: 'ud.' } });
        await tx.tipo.createMany({
          data: ['Filtros', 'Motor', 'Frenos', 'Suspensión', 'Otros'].map((nombre) => ({ nombre })),
        });
      }
      await registrarCambio(tx, admin.id, 'TIENDA_CREADA', { rubro: d.rubro });
      return { ok: true };
    });
  }
  async guardar(d: OpcionesTienda, usuario: UsuarioSesion) {
    await this.db.$transaction(async (tx) => {
      const { diasCotizacion, ...opciones } = d;
      const actual = await perfil(tx);
      if (!actual || (opciones.vehiculos && actual.rubro !== 'REPUESTOS'))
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
