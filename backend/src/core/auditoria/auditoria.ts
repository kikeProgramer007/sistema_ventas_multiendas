import type { Prisma } from '../../generated/prisma/client.js';
export async function registrarCambio(
  tx: Prisma.TransactionClient,
  usuarioId: number,
  accion: 'VEHICULO_GUARDADO' | 'TIENDA_CREADA' | 'OPCIONES_ACTUALIZADAS',
  detalle: Record<string, boolean | string | number | undefined>,
) {
  await tx.auditoria.create({ data: { usuarioId, accion, detalle: JSON.stringify(detalle) } });
}
