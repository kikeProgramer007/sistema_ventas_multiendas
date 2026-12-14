import { BadRequestException, StandardSchemaValidationPipe } from '@nestjs/common';

// Validación global con los esquemas de Zod declarados en @Body({ schema }) / @Query({ schema }).
// Respuesta de error: { message: 'Datos no válidos', errores: [{ campo, mensaje }] }
export function crearPipeValidacion() {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new BadRequestException({
        message: 'Datos no válidos',
        errores: issues.map((issue) => ({
          campo: (issue.path ?? [])
            .map((parte) => (typeof parte === 'object' ? parte.key : parte))
            .join('.'),
          mensaje: issue.message,
        })),
      }),
  });
}
