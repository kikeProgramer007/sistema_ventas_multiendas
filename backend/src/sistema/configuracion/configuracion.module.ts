import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ConfiguracionController } from './configuracion.controller.js';
import { ConfiguracionService, MAXIMO_LOGO } from './configuracion.service.js';
import { leerArchivo } from '../../shared/utilidades/leer-archivo.js';

@Module({
  controllers: [ConfiguracionController],
  providers: [ConfiguracionService],
  exports: [ConfiguracionService],
})
export class ConfiguracionModule implements NestModule {
  // El logo se sube tal cual (sin multipart): solo esta ruta lee el cuerpo como binario.
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(leerArchivo(MAXIMO_LOGO)).forRoutes({ path: 'configuracion/logo', method: RequestMethod.PUT });
  }
}
