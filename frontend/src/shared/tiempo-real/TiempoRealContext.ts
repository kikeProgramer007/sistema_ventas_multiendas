import { createContext, useContext } from 'react';

export type EstadoConexion = 'conectando' | 'conectado' | 'desconectado';

export const TiempoRealContext = createContext<EstadoConexion>('desconectado');

/** Estado de la conexión en tiempo real (para el indicador de la barra superior). */
export const useEstadoTiempoReal = () => useContext(TiempoRealContext);
