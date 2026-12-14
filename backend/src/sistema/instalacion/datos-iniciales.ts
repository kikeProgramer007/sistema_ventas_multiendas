// Preparación técnica. Solo la demo crea una cuenta de prueba y servicios médicos.
// Los usa el seed de desarrollo (npx prisma db seed) y la instalación (npm run preparar-base).
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { hashPassword } from '../../shared/utilidades/password.js';
import { PERMISOS } from '../../core/permisos/permisos.js';
import {SERVICIOS} from '../../rubros/farmacia/servicios-iniciales.js';
/** Datos mínimos para empezar. Se puede ejecutar varias veces: no duplica nada. */
export async function sembrarDatosIniciales(prisma: PrismaClient, demo = false) {
  for (const permiso of PERMISOS) {
    await prisma.permiso.upsert({
      where: { clave: permiso.clave },
      update: { nombre: permiso.nombre },
      create: { clave: permiso.clave, nombre: permiso.nombre },
    });
  }

  if ((await prisma.configuracion.count()) === 0) {
    await prisma.configuracion.create({
      data: { nombre: demo ? 'Mi Farmacia' : 'BITSYS Comercial', telefono: '', email: '', direccion: '' },
    });
  }
  // Identificador de la instalación (una sola vez; en las actualizaciones se conserva).
  await prisma.configuracion.updateMany({ where: { instalacionId: '' }, data: { instalacionId: randomUUID() } });

  if (await prisma.usuario.count()) {
    const config = await prisma.configuracion.findFirstOrThrow();
    await prisma.tienda.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1, rubro: 'FARMACIA', configuracionId: config.id },
    });
    if(!await prisma.cliente.count()) await prisma.cliente.create({data:{nombre:"Público general"}});
    return;
  }
  if (!demo) return;
  const config = await prisma.configuracion.findFirstOrThrow();
  await prisma.$transaction(async (tx) => {
    await tx.tienda.create({ data: { id: 1, rubro: 'FARMACIA', configuracionId: config.id } });
    if(!await tx.cliente.count()) await tx.cliente.create({data:{nombre:"Público general"}});
    await tx.servicio.createMany({ data: SERVICIOS.map((s) => ({ ...s, precioCentavos: 0 })) });
    await tx.usuario.create({
      data: {
        nombre: 'Administrador',
        correo: '',
        usuario: 'admin',
        claveHash: await hashPassword(process.env.SEED_ADMIN_PASSWORD || 'CambiaEsta123'),
        esAdmin: true,
      },
    });
  });
}
