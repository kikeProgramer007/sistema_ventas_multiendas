import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ProductosController } from './productos.controller.js';
import { ProductosService } from './productos.service.js';
import { ProductoImagenController } from './producto-imagen.controller.js';
import { MAXIMO_IMAGEN, ProductoImagenService } from './producto-imagen.service.js';
import { ConfiguracionModule } from '../../sistema/configuracion/configuracion.module.js';
import { leerArchivo } from '../../shared/utilidades/leer-archivo.js';
import { ImportacionProductosController } from './importacion.controller.js';
import { ImportacionProductosService, MAXIMO_BYTES_IMPORTAR } from './importacion.service.js';

@Module({
  imports: [ConfiguracionModule],
  controllers: [ImportacionProductosController, ProductoImagenController, ProductosController],
  providers: [ProductosService, ProductoImagenService, ImportacionProductosService],
  exports: [ProductosService],
})
export class ProductosModule implements NestModule {
  // La foto se sube tal cual (sin multipart): solo esta ruta lee el cuerpo como binario.
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(leerArchivo(MAXIMO_IMAGEN)).forRoutes({ path: 'productos/:id/imagen', method: RequestMethod.PUT });
    // Importación desde Excel: el .xlsx también llega como binario.
    consumer
      .apply(leerArchivo(MAXIMO_BYTES_IMPORTAR))
      .forRoutes({ path: 'productos/importar/revisar', method: RequestMethod.POST }, { path: 'productos/importar', method: RequestMethod.POST });
  }
}
