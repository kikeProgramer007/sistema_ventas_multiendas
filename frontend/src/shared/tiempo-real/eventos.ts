// Eventos que envía el backend (ver backend/src/eventos/eventos.gateway.ts).
export interface EventosServidor {
  'version:actualizada': () => void;
  'turnos:actualizados': () => void;
  'productos:actualizados': (datos: { ids: number[]; motivo: 'venta' | 'edicion' | 'anulacion' | 'compra' }) => void;
  'venta:registrada': (datos: { id: number; total: string; cliente: string; usuario: { id: number; nombre: string } }) => void;
  'venta:anulada': (datos: { id: number; total: string; usuario: { id: number; nombre: string } }) => void;
  'sonidos:actualizados': () => void;
  'notificacion:nueva': (datos: {
    id: number;
    titulo: string;
    categoria: string;
    paraUsuarioId: number | null;
    permiso: string | null;
    creadoPorId: number | null;
    sistema: boolean;
    programada: boolean;
  }) => void;
  'notificaciones:actualizadas': () => void;
  'configuracion:actualizada': () => void;
  'gastos:actualizados': () => void;
  'ingresos:actualizados': () => void;
}
