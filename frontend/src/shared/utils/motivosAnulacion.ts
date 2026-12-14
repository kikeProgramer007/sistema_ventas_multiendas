// Motivos de anulación (deben coincidir con los del backend: ventas, compras y gastos .schemas.ts).
export const MOTIVOS_ANULAR_VENTA = [
  'Devolución del cliente',
  'Cambio por otro producto',
  'Error al registrar la venta',
  'Venta duplicada',
  'Otro',
] as const;

export const MOTIVOS_ANULAR_COMPRA = [
  'Compra registrada dos veces',
  'Error en cantidades o costos',
  'Producto o proveedor equivocado',
  'Mercadería devuelta al proveedor',
  'Otro',
] as const;

export const MOTIVOS_ANULAR_INGRESO = ['Registrado dos veces', 'Monto o categoría equivocada', 'El ingreso no se recibió', 'Dinero devuelto', 'Otro'] as const;
export const MOTIVOS_ANULAR_GASTO = ['Registrado dos veces', 'Monto o categoría equivocada', 'El gasto no se realizó', 'Dinero devuelto', 'Otro'] as const;
