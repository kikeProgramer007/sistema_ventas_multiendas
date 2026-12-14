import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service.js';
import type { JwtPayload } from '../auth/auth.types.js';

// Eventos que el servidor envía a todas las pantallas abiertas (tiempo real).
export interface EventosServidor {
  'version:actualizada': Record<string, never>;
  'turnos:actualizados': Record<string, never>;
  /** Cambió el stock o los datos de uno o más productos. */
  'productos:actualizados': { ids: number[]; motivo: 'venta' | 'edicion' | 'anulacion' | 'compra' };
  /** Se registró una venta en alguna caja. */
  'venta:registrada': { id: number; total: string; cliente: string; usuario: { id: number; nombre: string } };
  /** Se anuló una venta (el stock ya fue devuelto). */
  'venta:anulada': { id: number; total: string; usuario: { id: number; nombre: string } };
  /** Cambiaron los sonidos o su configuración: cada pantalla la vuelve a leer. */
  'sonidos:actualizados': Record<string, never>;
  /** Llegó una notificación (cada pantalla decide si le corresponde según usuario y permiso). */
  'notificacion:nueva': {
    id: number;
    titulo: string;
    categoria: string;
    paraUsuarioId: number | null;
    permiso: string | null;
    creadoPorId: number | null;
    sistema: boolean;
    /** true = un recordatorio programado que llegó a su hora (se avisa también a quien lo creó). */
    programada: boolean;
  };
  /** Se registró o anuló un gasto. */
  'gastos:actualizados': Record<string, never>;
  'ingresos:actualizados': Record<string, never>;
  /** Cambiaron los datos de la empresa (nombre, logo, pie del ticket): recargarlos. */
  'configuracion:actualizada': Record<string, never>;
  /** Se eliminó o programó una notificación: recargar la lista. */
  'notificaciones:actualizadas': Record<string, never>;
}

// Canal Socket.IO en /socket.io (mismo puerto que la API).
// Solo se conectan usuarios con sesión válida: el token se revisa al conectar.
@WebSocketGateway({ cors: false })
export class EventosGateway implements OnGatewayInit {
  private readonly logger = new Logger('TiempoReal');

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
  ) {}

  afterInit(server: Server) {
    // Middleware de conexión: rechaza a quien no tenga un token válido o esté desactivado.
    server.use(async (socket: Socket, next) => {
      try {
        const token = String(socket.handshake.auth?.token ?? '');
        const payload = await this.jwt.verifyAsync<JwtPayload>(token);
        const usuario = await this.auth.sesionDeToken(payload);
        if (!usuario) throw new Error('Usuario desactivado');
        socket.data.usuario = usuario;
        next();
      } catch {
        next(new Error('No autorizado'));
      }
    });
    this.logger.log('Canal de tiempo real listo');
  }

  /** Envía un evento a todas las pantallas conectadas. */
  emitir<E extends keyof EventosServidor>(evento: E, datos: EventosServidor[E]) {
    this.server?.emit(evento, datos);
  }
}
