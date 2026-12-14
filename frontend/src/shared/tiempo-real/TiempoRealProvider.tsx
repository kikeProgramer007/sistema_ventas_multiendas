import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { versionKey } from '@/features/actualizaciones/hooks';
import { useAuth } from '@/features/auth/AuthContext';
import { tokenStorage } from '@/shared/api/tokenStorage';
import { estiloDe } from '@/features/notificaciones/presentacion';
import { notificar } from '@/shared/utils/notificar';
import type { EventosServidor } from './eventos';
import { TiempoRealContext, type EstadoConexion } from './TiempoRealContext';

const TONO_CATEGORIA: Record<string, 'info' | 'success' | 'warning' | 'error'> = {
  recordatorio: 'info',
  aviso: 'info',
  venta: 'success',
  compra: 'warning',
  gasto: 'error',
  stock: 'warning',
  caja: 'success',
};

// Conexión en tiempo real con el backend.
// Cuando otra caja vende o alguien edita productos, se refrescan los datos en pantalla
// (React Query vuelve a pedir solo lo que está a la vista).
export function TiempoRealProvider({ children }: { children: ReactNode }) {
  const { usuario, puede } = useAuth();
  // Se lee desde los eventos del canal sin reconectar el socket cuando cambian los permisos.
  const puedeRef = useRef(puede);
  useEffect(() => {
    puedeRef.current = puede;
  }, [puede]);
  const queryClient = useQueryClient();
  // 'conectando' mientras se abre el socket; luego lo actualizan los eventos del propio socket.
  const [estado, setEstado] = useState<EstadoConexion>('conectando');
  const usuarioId = usuario?.id;

  useEffect(() => {
    if (!usuarioId) return;
    const socket: Socket<EventosServidor> = io({
      auth: (cb) => cb({ token: tokenStorage.leer() }), // se lee en cada reconexión
      transports: ['websocket'],
      reconnectionDelayMax: 5000,
    });

    let conectadoAntes = false;
    socket.on('connect', () => {
      setEstado('conectado');
      // Al reconectar, recuperar los cambios perdidos sin modificar los filtros.
      if (conectadoAntes) {
        const modulos = new Set(['ventas', 'compras', 'productos', 'clientes', 'gastos', 'ingresos', 'notificaciones']);
        void queryClient.invalidateQueries({ predicate: (q) => modulos.has(String(q.queryKey[0])) });
      }
      conectadoAntes = true;
      // Volvió la conexión (ej: el servidor se reinició al actualizarse): revisar si cambió la versión.
      void queryClient.invalidateQueries({ queryKey: versionKey });
    });
    socket.on('disconnect', () => setEstado('desconectado'));
    socket.on('connect_error', () => setEstado('desconectado'));

    socket.on('version:actualizada', () => {
      if (puedeRef.current('configuracion')) void queryClient.invalidateQueries({ queryKey: versionKey });
    });

    socket.on('turnos:actualizados', () => {
      void queryClient.invalidateQueries({ queryKey: ['ventas'] });
    });

    socket.on('productos:actualizados', ({ motivo }) => {
      void queryClient.invalidateQueries({ queryKey: ['productos'] });
      if (motivo === 'compra') {
        void queryClient.invalidateQueries({ queryKey: ['compras'] });
        void queryClient.invalidateQueries({ queryKey: ['ventas'] });
      } else if (motivo === 'edicion') {
        void queryClient.invalidateQueries({ queryKey: ['ventas', 'buscar'] });
        void queryClient.invalidateQueries({ queryKey: ['ventas', 'rotacion'] });
      }
      // Ventas y anulaciones ya refrescan ['ventas'] en sus propios eventos.
    });

    socket.on('venta:registrada', (venta) => {
      void queryClient.invalidateQueries({ queryKey: ['ventas'] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
      // Aviso solo si la venta la hizo otra persona.
      if (venta.usuario.id !== usuarioId) {
        notificar.notificacion(`${venta.usuario.nombre} registró una venta`, {
          texto: `Bs ${venta.total}`,
          tono: 'success',
          icono: 'shopping-cart',
        });
      }
    });

    // El aviso de la anulación llega como notificación (campana), solo a quien ve ventas.
    socket.on('venta:anulada', () => {
      void queryClient.invalidateQueries({ queryKey: ['ventas'] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    });

    // Notificaciones: se recarga la campana y, si es para este usuario, se avisa al instante.
    socket.on('notificacion:nueva', (n) => {
      void queryClient.invalidateQueries({ queryKey: ['notificaciones'] });
      const paraMi =
        (n.paraUsuarioId === null || n.paraUsuarioId === usuarioId) &&
        (n.permiso === null || puedeRef.current(n.permiso)) &&
        !(n.sistema && n.creadoPorId === usuarioId);
      // Lo que uno mismo acaba de registrar ya tuvo su aviso; los programados sí avisan al llegar su hora.
      if (paraMi && (n.programada || n.creadoPorId !== usuarioId)) {
        const estilo = estiloDe(n.categoria);
        notificar.notificacion(n.categoria === 'recordatorio' ? `Recordatorio: ${n.titulo}` : n.titulo, {
          texto: estilo.nombre,
          tono: TONO_CATEGORIA[n.categoria] ?? 'info',
          icono: estilo.icono,
        });
      }
    });
    socket.on('notificaciones:actualizadas', () => {
      void queryClient.invalidateQueries({ queryKey: ['notificaciones'] });
    });

    // Gastos: cambian la lista y el efectivo de las cajas (arqueo, caja abierta, inicio).
    socket.on('gastos:actualizados', () => {
      void queryClient.invalidateQueries({ queryKey: ['gastos'] });
      void queryClient.invalidateQueries({ queryKey: ['ventas'] });
    });
    socket.on('ingresos:actualizados', () => {
      void queryClient.invalidateQueries({ queryKey: ['ingresos'] });
      void queryClient.invalidateQueries({ queryKey: ['ventas'] });
    });

    // Cambiaron el nombre, el logo o el pie del ticket: barra superior y configuración se actualizan.
    socket.on('configuracion:actualizada', () => {
      void queryClient.invalidateQueries({ queryKey: ['configuracion'] });
      void queryClient.invalidateQueries({ queryKey: ['marca'] });
    });

    // Otra PC cambió los sonidos: se vuelven a leer y se aplican sin recargar.
    socket.on('sonidos:actualizados', () => {
      void queryClient.invalidateQueries({ queryKey: ['sonidos'] });
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [usuarioId, queryClient]);

  return <TiempoRealContext.Provider value={usuarioId ? estado : 'desconectado'}>{children}</TiempoRealContext.Provider>;
}
