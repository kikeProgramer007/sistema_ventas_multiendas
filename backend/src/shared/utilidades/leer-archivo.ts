import type { NextFunction, Request, Response } from 'express';

/**
 * Middleware para rutas que reciben un archivo tal cual (sin multipart):
 * junta el cuerpo en un Buffer (req.body). Si pasa del máximo deja de guardar y marca
 * { excedido: bytes } para que el servicio responda con un mensaje claro (413).
 */
export function leerArchivo(maximoBytes: number) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const partes: Buffer[] = [];
    let total = 0;
    req.on('data', (parte: Buffer) => {
      total += parte.length;
      if (total <= maximoBytes) partes.push(parte);
    });
    req.on('end', () => {
      req.body = total > maximoBytes ? { excedido: total } : Buffer.concat(partes);
      next();
    });
    req.on('error', next);
  };
}

/** Tamaño excedido marcado por leerArchivo, o null. */
export function bytesExcedidos(cuerpo: unknown): number | null {
  const excedido = (cuerpo as { excedido?: unknown } | null)?.excedido;
  return typeof excedido === 'number' ? excedido : null;
}
