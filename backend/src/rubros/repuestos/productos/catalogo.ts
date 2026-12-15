import type { Prisma } from '../../../generated/prisma/client.js';
import type { CatalogoRubro } from '../../contrato.js';

/** Id positivo o null (los valores llegan como texto desde la URL). */
const id = (v: string | undefined) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** Productos que se aplican a algún vehículo que cumple la condición. */
const aplicaA = (version: Prisma.VersionVehiculoWhereInput): Prisma.ProductoWhereInput => ({
  repuesto: { aplicaciones: { some: { version } } },
});

/**
 * Filtros del catálogo de Cotizaciones en Repuestos: lo que pregunta el cliente de un taller de
 * camiones (marca del repuesto, marca / modelo / motor del vehículo y dónde está en el depósito).
 * Solo se ofrecen opciones que tienen algún producto activo.
 */
export const catalogoRepuestos: CatalogoRubro = {
  async filtros(db) {
    const conProducto = { producto: { activo: true } } satisfies Prisma.ProductoRepuestoWhereInput;
    const conAplicacion = { aplicaciones: { some: { repuesto: conProducto } } } satisfies Prisma.VersionVehiculoWhereInput;
    const [marcas, ubicaciones, marcasVehiculo, modelos, motores] = await Promise.all([
      db.marca.findMany({ where: { repuestos: { some: conProducto } }, orderBy: { nombre: 'asc' } }),
      db.ubicacion.findMany({ where: { repuestos: { some: conProducto } }, orderBy: { nombre: 'asc' } }),
      db.marcaVehiculo.findMany({ where: { modelos: { some: { versiones: { some: conAplicacion } } } }, orderBy: { nombre: 'asc' } }),
      db.modeloVehiculo.findMany({ where: { versiones: { some: conAplicacion } }, orderBy: { nombre: 'asc' } }),
      db.versionVehiculo.findMany({
        where: { ...conAplicacion, motor: { not: null } },
        select: { motor: true },
        distinct: ['motor'],
        orderBy: { motor: 'asc' },
      }),
    ]);
    return [
      { clave: 'marca', titulo: 'Marca del repuesto', icono: 'tag', opciones: marcas.map((m) => ({ valor: String(m.id), texto: m.nombre })) },
      { clave: 'vehiculo', titulo: 'Marca del vehículo', icono: 'truck', opciones: marcasVehiculo.map((m) => ({ valor: String(m.id), texto: m.nombre })) },
      {
        clave: 'modelo',
        titulo: 'Modelo',
        icono: 'car',
        depende: 'vehiculo',
        opciones: modelos.map((m) => ({ valor: String(m.id), texto: m.nombre, padre: String(m.marcaId) })),
      },
      { clave: 'motor', titulo: 'Motor', icono: 'cogs', opciones: motores.map((v) => ({ valor: v.motor!, texto: v.motor! })) },
      { clave: 'ubicacion', titulo: 'Ubicación', icono: 'map-marker', opciones: ubicaciones.map((u) => ({ valor: String(u.id), texto: u.nombre })) },
    ];
  },

  condiciones(f) {
    const condiciones: Prisma.ProductoWhereInput[] = [];
    const marca = id(f.marca);
    const ubicacion = id(f.ubicacion);
    const vehiculo = id(f.vehiculo);
    const modelo = id(f.modelo);
    const motor = f.motor?.trim().slice(0, 60);
    if (marca) condiciones.push({ repuesto: { marcaId: marca } });
    if (ubicacion) condiciones.push({ repuesto: { ubicacionId: ubicacion } });
    // Modelo, marca y motor del vehículo se cumplen en la misma versión (no en versiones distintas).
    const version: Prisma.VersionVehiculoWhereInput = {
      ...(modelo ? { modeloId: modelo } : vehiculo ? { modelo: { marcaId: vehiculo } } : {}),
      ...(motor ? { motor } : {}),
    };
    if (Object.keys(version).length) condiciones.push(aplicaA(version));
    return condiciones;
  },
};
