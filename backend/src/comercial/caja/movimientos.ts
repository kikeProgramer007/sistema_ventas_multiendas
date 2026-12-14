import { ConflictException } from '@nestjs/common';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { exigirCajaDelDia } from './control-caja.js';

// El alcance se aplica también al detalle y a las exportaciones. 0 = fuera de caja.
export function alcanceMovimiento(usuario: UsuarioSesion, turnoId?: number) {
  if (usuario.esAdmin) return turnoId === undefined ? {} : { turnoId: turnoId || null };
  return {
    usuarioId: usuario.id,
    turno: { is: { usuarioId: usuario.id, cerradaEn: null } },
    ...(turnoId === undefined ? {} : { turnoId }),
  };
}

export async function turnoMovimiento(tx: Prisma.TransactionClient, usuario: UsuarioSesion, efectivo: number) {
  const turno = await tx.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null } });
  if (!turno && (!usuario.esAdmin || efectivo > 0)) {
    throw new ConflictException({
      codigo: 'CAJA_CERRADA',
      message: usuario.esAdmin ? 'Abre tu caja para mover efectivo. Fuera de caja solo puedes registrar QR.' : 'Abre tu caja para registrar movimientos.',
    });
  }
  // La restricción por fecha aplica a movimientos con efectivo, incluido el pago mixto.
  if (turno && efectivo > 0) await exigirCajaDelDia(tx, turno);
  return turno;
}
