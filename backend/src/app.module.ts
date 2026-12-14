import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { PrismaModule } from './core/database/prisma.module.js';
import { AuthModule } from './core/auth/auth.module.js';
import { CatalogosModule } from './comercial/catalogos/catalogos.module.js';
import { ProductosModule } from './comercial/productos/productos.module.js';
import { ClientesModule } from './comercial/clientes/clientes.module.js';
import { UsuariosModule } from './sistema/usuarios/usuarios.module.js';
import { EventosModule } from './core/eventos/eventos.module.js';
import { VentasModule } from './comercial/ventas/ventas.module.js';
import { ConfiguracionModule } from './sistema/configuracion/configuracion.module.js';
import { ReportesModule } from './comercial/reportes/reportes.module.js';
import { SaludModule } from './sistema/salud/salud.module.js';
import { ExportacionModule } from './shared/exportacion/exportacion.module.js';
import { TableroModule } from './comercial/tablero/tablero.module.js';
import { GastosModule } from './comercial/gastos/gastos.module.js';
import { IngresosModule } from './comercial/ingresos/ingresos.module.js';
import { ComprasModule } from './comercial/compras/compras.module.js';
import { ServiciosModule } from './comercial/servicios/servicios.module.js';
import { ProveedoresModule } from './comercial/proveedores/proveedores.module.js';
import { CajaModule } from './comercial/caja/caja.module.js';
import { RespaldosModule } from './sistema/respaldos/respaldos.module.js';
import { SonidosModule } from './sistema/sonidos/sonidos.module.js';
import { NotificacionesModule } from './sistema/notificaciones/notificaciones.module.js';
import { AccesoModule } from './sistema/acceso/acceso.module.js';
import { LicenciaModule } from './sistema/licencias/licencia.module.js';
import { ActualizacionesModule } from './sistema/actualizaciones/actualizaciones.module.js';
import { ErroresFilter } from './shared/utilidades/errores.filter.js';

import { TiendaModule } from './sistema/tiendas/tienda.module.js';
import {CotizacionesModule} from './comercial/cotizaciones/cotizaciones.module.js';
import {VehiculosModule} from './rubros/repuestos/vehiculos/vehiculos.module.js';
@Module({
  imports: [
    TiendaModule,VehiculosModule,
    ExportacionModule,
    TableroModule,
    GastosModule,
    IngresosModule,
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    CatalogosModule,
    ProductosModule,
    ClientesModule,
    UsuariosModule,
    EventosModule,
    VentasModule,
    CotizacionesModule,
    ConfiguracionModule,
    ReportesModule,
    SaludModule,
    ComprasModule,
    ServiciosModule,
    ProveedoresModule,
    CajaModule,
    RespaldosModule,
    SonidosModule,
    NotificacionesModule,
    AccesoModule,
    // Después de AuthModule: su guard global corre después del de la sesión.
    LicenciaModule,
    ActualizacionesModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: ErroresFilter }],
})
export class AppModule {}
