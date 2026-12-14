import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EventosGateway } from './eventos.gateway.js';

// Global: cualquier servicio puede inyectar EventosGateway para avisar cambios en tiempo real.
@Global()
@Module({
  imports: [AuthModule],
  providers: [EventosGateway],
  exports: [EventosGateway],
})
export class EventosModule {}
