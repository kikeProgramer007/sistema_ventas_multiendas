import { randomUUID } from 'node:crypto';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';

/**
 * Formato único de error de toda la API:
 * {
 *   statusCode: 409,
 *   error: "Conflicto",                       // tipo de error, para el título
 *   message: "Esta venta ya fue anulada.",    // descripción para el usuario
 *   codigo?: "PRECIO_CAMBIO",                 // código de negocio (opcional)
 *   errores?: [{ campo, mensaje }],           // errores de validación por campo
 *   detalle?: "…",                            // información técnica (se muestra plegada)
 *   referencia: "7F3A9C21",                   // para buscar el error en el registro del servidor
 *   metodo: "POST", ruta: "/api/ventas/5/anular", fecha: "2026-11-29T21:00:00.000Z"
 * }
 * Los 5xx se registran con su referencia y el stack. El stack solo viaja al navegador fuera de producción.
 */
@Catch()
export class ErroresFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errores');
  private readonly produccion = process.env.NODE_ENV === 'production';

  catch(excepcion: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const referencia = randomUUID().slice(0, 8).toUpperCase();
    const ruta = (req.originalUrl ?? req.url ?? '').split('?')[0]; // sin query: puede llevar el token del canal en vivo
    const base = { referencia, metodo: req.method, ruta, fecha: new Date().toISOString() };
    const cuerpo = { ...this.describir(excepcion), ...base };

    if (cuerpo.statusCode >= 500) {
      const stack = excepcion instanceof Error ? excepcion.stack : String(excepcion);
      this.logger.error(`[${referencia}] ${req.method} ${ruta} → ${cuerpo.statusCode}`, stack);
    } else {
      this.logger.warn(`[${referencia}] ${req.method} ${ruta} → ${cuerpo.statusCode}: ${cuerpo.message}`);
    }

    // Si ya se empezó a enviar la respuesta (PDF, canal en vivo), solo se puede cortar.
    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(cuerpo.statusCode).json(cuerpo);
  }

  private describir(excepcion: unknown): CuerpoError {
    if (excepcion instanceof HttpException) return this.deHttp(excepcion);
    if (excepcion instanceof Prisma.PrismaClientKnownRequestError) return this.dePrisma(excepcion);

    const error = excepcion instanceof Error ? excepcion : new Error(String(excepcion));
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: TIPOS[500],
      message: 'Ocurrió un error interno en el servidor. Si se repite, comparte el detalle con soporte.',
      detalle: this.produccion ? `${error.name}: ${error.message}` : (error.stack ?? `${error.name}: ${error.message}`),
    };
  }

  private deHttp(excepcion: HttpException): CuerpoError {
    const statusCode = excepcion.getStatus();
    const respuesta = excepcion.getResponse();
    // Se conserva todo lo que mandó el servicio (message, errores, codigo, detalle…).
    const extra = typeof respuesta === 'object' && respuesta !== null ? (respuesta as Record<string, unknown>) : {};
    const crudo = typeof respuesta === 'string' ? respuesta : extra.message;
    let message = Array.isArray(crudo) ? crudo.join('. ') : typeof crudo === 'string' ? crudo : excepcion.message;

    // Mensajes en inglés que genera Express/Nest por su cuenta.
    let detalle = typeof extra.detalle === 'string' ? extra.detalle : undefined;
    if (statusCode === 404 && /^Cannot (GET|POST|PATCH|PUT|DELETE) /.test(message)) {
      detalle = message.split('?')[0]; // sin la query (puede traer el token)
      message = 'La ruta solicitada no existe en el servidor.';
    } else if (statusCode === 400 && /JSON/i.test(message)) {
      detalle = message;
      message = 'Los datos enviados no tienen un formato válido.';
    } else if (statusCode === 413 && /too large/i.test(message)) {
      detalle = message;
      message = 'Los datos enviados son demasiado grandes.';
    }

    return { ...extra, statusCode, error: TIPOS[statusCode] ?? (statusCode >= 500 ? TIPOS[500] : 'Error'), message, detalle };
  }

  private dePrisma(error: Prisma.PrismaClientKnownRequestError): CuerpoError {
    const conocidos: Record<string, [number, string]> = {
      P2002: [HttpStatus.CONFLICT, 'Ya existe un registro con ese valor'],
      P2003: [HttpStatus.CONFLICT, 'El registro está relacionado con otros datos'],
      P2025: [HttpStatus.NOT_FOUND, 'Registro no encontrado'],
    };
    const [statusCode, message] = conocidos[error.code] ?? [HttpStatus.INTERNAL_SERVER_ERROR, 'Error en la base de datos'];
    const objetivo = error.meta?.target ?? error.meta?.field_name ?? error.meta?.modelName;
    const detalle = `Base de datos (${error.code})${objetivo ? ` en ${JSON.stringify(objetivo)}` : ''}`;
    return { statusCode, error: TIPOS[statusCode] ?? TIPOS[500], message, detalle };
  }
}

interface CuerpoError {
  statusCode: number;
  error: string;
  message: string;
  detalle?: string;
  [extra: string]: unknown;
}

const TIPOS: Record<number, string> = {
  400: 'Datos no válidos',
  401: 'Sesión no válida',
  403: 'Sin permiso',
  404: 'No encontrado',
  409: 'No se puede completar',
  413: 'Datos demasiado grandes',
  422: 'No se puede procesar',
  429: 'Demasiados intentos',
  500: 'Error del servidor',
  502: 'Servidor no disponible',
  503: 'Servidor no disponible',
};
