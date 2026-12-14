import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { leerArchivo } from '../../shared/utilidades/leer-archivo.js';
import { MAXIMO_BYTES } from './sonidos.eventos.js';
import { SonidosController } from './sonidos.controller.js';
import { SonidosService } from './sonidos.service.js';

@Module({
  controllers: [SonidosController],
  providers: [SonidosService],
})
export class SonidosModule implements NestModule {
  // El archivo se sube tal cual (sin multipart): solo esta ruta lee el cuerpo como binario.
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(leerArchivo(MAXIMO_BYTES)).forRoutes({ path: 'sonidos', method: RequestMethod.POST });
  }
}
