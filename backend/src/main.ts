import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { crearPipeValidacion } from './shared/validaciones/validacion.js';
import { carpetaDescargas } from './sistema/acceso/descargas.js';
import { esNube, modalidad } from './sistema/modalidad/modalidad.js';

async function bootstrap() {
  modalidad(); // valida MODO al arrancar: un valor equivocado detiene el servicio con un mensaje claro
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Detrás de Nginx (VPS) la IP real llega en X-Forwarded-For. Sin esto,
  // todos los usuarios parecerían venir de 127.0.0.1 y el límite de intentos
  // del login los bloquearía juntos. En la PC del cliente se deja en false.
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(crearPipeValidacion());
  app.enableShutdownHooks();

  // Documentación de la API en /docs (desactívala en producción con SWAGGER=false)
  if (process.env.SWAGGER !== 'false') {
    const config = new DocumentBuilder()
      .setTitle('BITSYS Comercial - API')
      .setDescription(
        'API de gestión comercial.\n\n' +
          '1. Ejecuta **POST /api/auth/login** con tu usuario y clave.\n' +
          '2. Copia el `token` de la respuesta.\n' +
          '3. Pulsa **Authorize** (arriba a la derecha) y pégalo.\n\n' +
          'Los montos se envían como texto con hasta 2 decimales (ej: "10.50").',
      )
      .setVersion('2.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config), {
      customSiteTitle: 'BITSYS API',
      swaggerOptions: { persistAuthorization: true },
    });
  }

  // Instalador de colaboradores: se descarga desde el enlace de "Compartir acceso" (solo versión instalada).
  if (!esNube()) app.useStaticAssets(carpetaDescargas(), {
    prefix: '/descargas',
    index: false,
    maxAge: 0,
    setHeaders: (res) => res.setHeader('Content-Disposition', 'attachment'),
  });

  servirFrontend(app);

  await app.listen(process.env.PORT ?? 3000, process.env.BIND_ADDRESS ?? '0.0.0.0');
}

/**
 * En producción el backend también entrega la pantalla (frontend/dist), así todo
 * funciona con un solo servicio y una sola dirección: http://NOMBRE-PC:3000
 * En desarrollo (sin build del frontend) no hace nada: se usa Vite en el puerto 5173.
 */
function servirFrontend(app: NestExpressApplication) {
  const carpeta = resolve(process.env.FRONTEND_DIR ?? join(import.meta.dirname, '..', '..', 'frontend', 'dist'));
  const indice = join(carpeta, 'index.html');
  if (!existsSync(indice)) return;

  // Archivos con hash en el nombre (assets/): se pueden guardar en caché un año.
  app.useStaticAssets(join(carpeta, 'assets'), { prefix: '/assets', immutable: true, maxAge: '365d' });
  app.useStaticAssets(carpeta, { index: false, maxAge: '1h' });

  // Cualquier otra ruta de la aplicación (/productos, /ventas/nueva...) devuelve index.html
  // y React decide qué pantalla mostrar. La API, Socket.IO, /docs y /descargas siguen su camino.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || /^\/(api|socket\.io|docs|descargas)(\/|$)/.test(req.path)) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indice);
  });
}
await bootstrap();
