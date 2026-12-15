import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

/**
 * Levanta la API real (todos los módulos, guard de permisos, validación,
 * transacciones) contra una base SQLite temporal creada con las mismas
 * migraciones de prisma/migrations. Cada archivo de tests tiene su propia base.
 */
export interface AppDePrueba {
  app: INestApplication<App>;
  http: () => ReturnType<typeof request>;
  prisma: import('../../src/core/database/prisma.service.js').PrismaService;
  catalogo: { tipoId: number; presentacionId: number; laboratorioId: number };
  /** Inicia sesión y abre la caja (abrirCaja = false para no abrirla). */
  login: (usuario: string, clave: string, abrirCaja?: boolean) => Promise<string>;
  crearUsuario: (usuario: string, permisos: string[], esAdmin?: boolean) => Promise<{ id: number; token: string }>;
  /** Crea un producto. Precio y costo en centavos. `loteId` queda igual al id (las ventas ya no usan lote). */
  crearProducto: (datos: {
    existencia: number;
    precio?: number;
    costo?: number;
    vencimiento?: string | null;
    codigo?: string;
    stockMinimo?: number;
    unidadesPorTira?: number;
    precioTira?: number;
  }) => Promise<{ id: number; loteId: number }>;
  /** Suma unidades al stock del producto. Devuelve el id del producto. */
  crearLote: (productoId: number, datos: { existencia: number; costo?: number; vencimiento?: string | null }) => Promise<number>;
  stock: (productoId: number) => Promise<number>;
  stockLote: (productoId: number) => Promise<number>;
  cerrar: () => Promise<void>;
}

export const CLAVE_ADMIN = 'Admin12345';
const CLAVE_USUARIOS = 'clave123';

export interface OpcionesAppDePrueba {
  /** Rubro de la tienda de prueba (FARMACIA por defecto). Los productos se crean con la ficha de ese rubro. */
  rubro?: 'FARMACIA' | 'REPUESTOS';
}

export async function crearAppDePrueba({ rubro = 'FARMACIA' }: OpcionesAppDePrueba = {}): Promise<AppDePrueba> {
  // 1) Base temporal con el esquema de las migraciones
  const carpeta = mkdtempSync(join(tmpdir(), 'farmacia-test-'));
  const archivo = join(carpeta, 'test.db');
  const migraciones = join(import.meta.dirname, '..', '..', 'prisma', 'migrations');
  const db = new Database(archivo);
  for (const dir of readdirSync(migraciones).filter((d) => /^\d+_/.test(d)).sort()) {
    db.exec(readFileSync(join(migraciones, dir, 'migration.sql'), 'utf8'));
  }
  db.close();

  process.env.DATABASE_URL = `file:${archivo}`;
  process.env.JWT_SECRET = 'secreto-de-pruebas-0123456789';
  process.env.SWAGGER = 'false';
  process.env.RESPALDOS_DIR = join(carpeta, 'respaldos');
  process.env.RESPALDOS_AUTOMATICOS = 'false';
  process.env.ACTUALIZACIONES_AUTOMATICAS = 'false'; // las pruebas no consultan internet
  // Licencia: archivo propio de cada prueba y un equipo fijo (sin consultar la placa de la PC).
  process.env.LICENCIA_ARCHIVO = join(carpeta, 'licencia.json');
  process.env.LICENCIA_EQUIPO ??= 'equipo-de-pruebas';

  // Import dinámico: los módulos leen las variables de entorno al cargarse.
  const { AppModule } = await import('../../src/app.module.js');
  const { crearPipeValidacion } = await import('../../src/shared/validaciones/validacion.js');
  const { PrismaService } = await import('../../src/core/database/prisma.service.js');
  const { hashPassword } = await import('../../src/shared/utilidades/password.js');
  const { PERMISOS } = await import('../../src/core/permisos/permisos.js');

  const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = modulo.createNestApplication<INestApplication<App>>({ logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(crearPipeValidacion());
  await app.init();
  const prisma = app.get(PrismaService);

  // 2) Datos mínimos (lo mismo que hace el seed)
  // upsert: algunas migraciones ya crean su permiso (ej: "gastos").
  for (const p of PERMISOS) {
    await prisma.permiso.upsert({ where: { clave: p.clave }, update: { nombre: p.nombre }, create: { clave: p.clave, nombre: p.nombre } });
  }
  await prisma.configuracion.create({ data: { nombre: 'Farmacia de Prueba', telefono: '', email: '', direccion: '' } });
  await prisma.tienda.create({ data: { id: 1, rubro, configuracionId: 1 } });
  await prisma.cliente.create({ data: { nombre: 'Público general' } });
  await prisma.usuario.create({
    data: { nombre: 'Administrador', usuario: 'admin', correo: '', claveHash: await hashPassword(CLAVE_ADMIN), esAdmin: true },
  });
  const tipo = await prisma.tipo.create({ data: { nombre: 'Analgésicos' } });
  const presentacion = await prisma.presentacion.create({ data: { nombre: 'Caja x 10', nombreCorto: 'CJ x10' } });
  const laboratorio = await prisma.laboratorio.create({ data: { nombre: 'IFA', direccion: '' } });
  const catalogo = { tipoId: tipo.id, presentacionId: presentacion.id, laboratorioId: laboratorio.id };

  const http = () => request(app.getHttpServer());
  let codigo = 0;

  const login = async (usuario: string, clave: string, abrirCaja = true) => {
    const res = await http().post('/api/auth/login').send({ usuario, clave }).expect(200);
    const token = res.body.token as string;
    // Para vender hace falta la caja abierta: se abre (si el usuario puede vender y no la tiene).
    if (abrirCaja) await http().post('/api/caja/turno/abrir').set('Authorization', `Bearer ${token}`).send({ montoInicial: '0' });
    return token;
  };

  const crearLote: AppDePrueba['crearLote'] = async (productoId, { existencia, costo = 600 }) => {
    await prisma.producto.update({
      where: { id: productoId },
      data: { existencia: { increment: existencia }, precioCompraCentavos: costo },
    });
    return productoId;
  };

  return {
    app,
    http,
    prisma,
    catalogo,
    login,
    async crearUsuario(usuario, permisos, esAdmin = false) {
      const creado = await prisma.usuario.create({
        data: {
          nombre: usuario,
          usuario,
          correo: '',
          esAdmin,
          claveHash: await hashPassword(CLAVE_USUARIOS),
          permisos: { create: permisos.map((clave) => ({ permiso: { connect: { clave } } })) },
        },
      });
      return { id: creado.id, token: await login(usuario, CLAVE_USUARIOS) };
    },
    async crearProducto({ existencia, precio = 1000, costo = 600, codigo: cod, stockMinimo = 10, unidadesPorTira = 0, precioTira }) {
      const p = await prisma.producto.create({
        data: {
          codigo: cod ?? `T${String(++codigo).padStart(5, '0')}`,
          descripcion: `Producto de prueba ${codigo}`,
          precioCentavos: precio,
          precioCompraCentavos: costo,
          stockMinimo,
          unidadesPorTira,
          precioTiraCentavos: precioTira ?? null,
          existencia,
          tipoId: catalogo.tipoId,
          presentacionId: catalogo.presentacionId,
          ...(rubro === 'FARMACIA'
            ? { farmacia: { create: { laboratorioId: catalogo.laboratorioId } } }
            : { repuesto: { create: { parte: '', oem: '', procedencia: '' } } }),
        },
      });
      return { id: p.id, loteId: p.id };
    },
    crearLote,
    async stock(productoId) {
      const p = await prisma.producto.findUniqueOrThrow({ where: { id: productoId }, select: { existencia: true } });
      return p.existencia;
    },
    async stockLote(productoId) {
      const p = await prisma.producto.findUniqueOrThrow({ where: { id: productoId }, select: { existencia: true } });
      return p.existencia;
    },
    async cerrar() {
      await app.close();
      rmSync(carpeta, { recursive: true, force: true });
    },
  };
}

/** "aaaa-mm-dd" desplazado N días desde hoy (hora local). */
export function diasDesdeHoy(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
}
