// Inventario de DEMOSTRACIÓN: catálogo, proveedores, productos con lotes, clientes y precios de
// servicios, para poder vender apenas se instala. NO se usa en la instalación del cliente
// (allí la farmacia registra sus propios productos).
//
// Uso:  npm run cargar-demo        (después de npm run build)
//       npm run cargar-demo:dev    (en desarrollo, sin compilar)
//
// Los vencimientos son relativos a HOY, así la demo siempre muestra lotes por vencer (en rojo),
// un lote vencido, productos con stock bajo y uno agotado. Los códigos de barras son de ejemplo
// (prefijo 777 de Bolivia con dígito verificador válido), no son los de los productos reales.
import type { PrismaClient } from '../../generated/prisma/client.js';
import { enDias } from '../../shared/utilidades/fechas.js';
import { hashPassword } from '../../shared/utilidades/password.js';
import type { Empaque } from '../../comercial/productos/empaques.js';

// ---------------------------------------------------------------- catálogo
const TIPOS = [
  'Analgésicos y antipiréticos',
  'Antiinflamatorios',
  'Antibióticos',
  'Antigripales y respiratorios',
  'Antialérgicos',
  'Gastrointestinales',
  'Cardiovasculares',
  'Antidiabéticos',
  'Vitaminas y suplementos',
  'Dermatológicos',
  'Hidratación',
  'Material de curación',
  'Higiene y cuidado personal',
] as const;

const PRESENTACIONES = [
  ['Caja', 'CJ'],
  ['Frasco', 'FCO'],
  ['Sobre', 'SOB'],
  ['Tubo', 'TUB'],
  ['Ampolla', 'AMP'],
  ['Unidad', 'UND'],
  ['Paquete', 'PQT'],
  ['Inhalador', 'INH'],
] as const;

const LABORATORIOS = [
  ['INTI', 'La Paz'],
  ['Bagó', 'La Paz'],
  ['Vita', 'La Paz'],
  ['Cofar', 'Santa Cruz'],
  ['Alcos', 'La Paz'],
  ['IFA', 'Santa Cruz'],
  ['Terbol', 'Cochabamba'],
  ['Delta', 'La Paz'],
  ['Bayer', 'Importado'],
  ['Genérico importado', 'Importado'],
] as const;

const PROVEEDORES = [
  { nombre: 'Droguería INTI', telefono: '', direccion: 'La Paz' },
  { nombre: 'Distribuidora Bagó', telefono: '', direccion: 'La Paz' },
  { nombre: 'Droguería Cofar', telefono: '', direccion: 'Santa Cruz' },
  { nombre: 'Importadora Médica del Sur', telefono: '', direccion: 'El Alto' },
] as const;

type Tipo = (typeof TIPOS)[number];
type Presentacion = (typeof PRESENTACIONES)[number][1];
type Laboratorio = (typeof LABORATORIOS)[number][0];
type Proveedor = (typeof PROVEEDORES)[number]['nombre'];

/** Lote: envases comprados, costo por envase (Bs), vence en N días (null = no vence), proveedor */
type LoteDemo = [envases: number, costo: number, venceEnDias: number | null, proveedor: Proveedor];

interface ProductoDemo {
  nombre: string;
  tipo: Tipo;
  pres: Presentacion;
  lab: Laboratorio;
  /** Precio del envase (Bs) */
  precio: number;
  /** Unidades por envase y precio por unidad suelta (venta fraccionada) */
  porEnvase?: number;
  precioUnidad?: number;
  /** Nombre del envase al venderlo entero (por defecto tira) */
  empaque?: Empaque;
  /** Stock mínimo en UNIDADES */
  minimo: number;
  lotes: LoteDemo[];
}

const INTI: Proveedor = 'Droguería INTI';
const BAGO: Proveedor = 'Distribuidora Bagó';
const COFAR: Proveedor = 'Droguería Cofar';
const IMPORT: Proveedor = 'Importadora Médica del Sur';

// prettier-ignore
const PRODUCTOS: ProductoDemo[] = [
  // --- Analgésicos (tabletas: se venden por caja o sueltas)
  { nombre: 'Paracetamol 500 mg x 100 tab.', tipo: 'Analgésicos y antipiréticos', pres: 'CJ', lab: 'INTI', precio: 25, porEnvase: 100, precioUnidad: 0.3, minimo: 100,
    lotes: [[2, 16, 40, INTI], [5, 16, 540, INTI]] },
  { nombre: 'Paracetamol jarabe 120 mg/5 ml 100 ml', tipo: 'Analgésicos y antipiréticos', pres: 'FCO', lab: 'Vita', precio: 12, minimo: 5,
    lotes: [[10, 7.5, 300, INTI]] },
  { nombre: 'Aspirina 500 mg x 100 tab.', tipo: 'Analgésicos y antipiréticos', pres: 'CJ', lab: 'Bayer', precio: 60, porEnvase: 100, precioUnidad: 0.7, minimo: 50,
    lotes: [[2, 42, 420, IMPORT]] },
  { nombre: 'Metamizol 500 mg x 100 tab.', tipo: 'Analgésicos y antipiréticos', pres: 'CJ', lab: 'Cofar', precio: 30, porEnvase: 100, precioUnidad: 0.4, minimo: 100,
    lotes: [[3, 19, 380, COFAR]] },
  { nombre: 'Metamizol 1 g/2 ml ampolla', tipo: 'Analgésicos y antipiréticos', pres: 'AMP', lab: 'Delta', precio: 4, minimo: 10,
    lotes: [[30, 2.2, 250, BAGO]] },
  // --- Antiinflamatorios
  { nombre: 'Ibuprofeno 400 mg x 100 tab.', tipo: 'Antiinflamatorios', pres: 'CJ', lab: 'IFA', precio: 35, porEnvase: 100, precioUnidad: 0.5, minimo: 100,
    lotes: [[1, 22, 25, COFAR], [4, 22, 610, COFAR]] },
  { nombre: 'Diclofenaco sódico 50 mg x 100 tab.', tipo: 'Antiinflamatorios', pres: 'CJ', lab: 'INTI', precio: 28, porEnvase: 100, precioUnidad: 0.4, minimo: 100,
    lotes: [[3, 17, 470, INTI]] },
  { nombre: 'Diclofenaco gel 1% 50 g', tipo: 'Antiinflamatorios', pres: 'TUB', lab: 'Bagó', precio: 22, minimo: 5,
    lotes: [[12, 14, 520, BAGO]] },
  { nombre: 'Naproxeno 550 mg x 10 tab.', tipo: 'Antiinflamatorios', pres: 'CJ', lab: 'Bagó', precio: 15, porEnvase: 10, precioUnidad: 1.8, minimo: 20,
    lotes: [[8, 9.5, 330, BAGO]] },
  { nombre: 'Ketorolaco 10 mg x 10 tab.', tipo: 'Antiinflamatorios', pres: 'CJ', lab: 'Terbol', precio: 12, porEnvase: 10, precioUnidad: 1.5, minimo: 20,
    lotes: [[6, 7, 290, COFAR]] },
  { nombre: 'Dexametasona 4 mg/ml ampolla', tipo: 'Antiinflamatorios', pres: 'AMP', lab: 'Delta', precio: 6, minimo: 10,
    lotes: [[25, 3.5, 200, BAGO]] },
  // --- Antibióticos
  { nombre: 'Amoxicilina 500 mg x 100 cáps.', tipo: 'Antibióticos', pres: 'CJ', lab: 'Cofar', precio: 70, porEnvase: 100, precioUnidad: 0.9, minimo: 100,
    lotes: [[1, 48, 45, COFAR], [3, 48, 500, COFAR]] },
  { nombre: 'Amoxicilina suspensión 250 mg/5 ml 60 ml', tipo: 'Antibióticos', pres: 'FCO', lab: 'Vita', precio: 18, minimo: 5,
    lotes: [[8, 11, 260, INTI]] },
  { nombre: 'Azitromicina 500 mg x 3 tab.', tipo: 'Antibióticos', pres: 'CJ', lab: 'Bagó', precio: 25, porEnvase: 3, precioUnidad: 9, minimo: 6,
    lotes: [[10, 15, 440, BAGO]] },
  { nombre: 'Ciprofloxacino 500 mg x 10 tab.', tipo: 'Antibióticos', pres: 'CJ', lab: 'IFA', precio: 20, porEnvase: 10, precioUnidad: 2.5, minimo: 20,
    lotes: [[6, 12, 350, COFAR]] },
  { nombre: 'Metronidazol 500 mg x 10 tab.', tipo: 'Antibióticos', pres: 'CJ', lab: 'INTI', precio: 10, porEnvase: 10, precioUnidad: 1.2, minimo: 20,
    lotes: [[1, 6, 300, INTI]] }, // stock bajo
  { nombre: 'Cotrimoxazol 800/160 mg x 10 tab.', tipo: 'Antibióticos', pres: 'CJ', lab: 'Cofar', precio: 9, porEnvase: 10, precioUnidad: 1, minimo: 20,
    lotes: [[5, 5, 410, COFAR]] },
  // --- Antigripales y respiratorios
  { nombre: 'Antigripal día x 12 tab.', tipo: 'Antigripales y respiratorios', pres: 'CJ', lab: 'INTI', precio: 18, porEnvase: 12, precioUnidad: 1.7, minimo: 24,
    lotes: [[10, 11, 380, INTI]] },
  { nombre: 'Antigripal noche sobre', tipo: 'Antigripales y respiratorios', pres: 'SOB', lab: 'INTI', precio: 3.5, minimo: 20,
    lotes: [[50, 2.3, 15, INTI], [100, 2.3, 400, INTI]] },
  { nombre: 'Ambroxol jarabe 30 mg/5 ml 120 ml', tipo: 'Antigripales y respiratorios', pres: 'FCO', lab: 'Bagó', precio: 20, minimo: 5,
    lotes: [[3, 12.5, -10, BAGO], [10, 12.5, 480, BAGO]] }, // un lote ya vencido (para retirar)
  { nombre: 'Mentisan ungüento 30 g', tipo: 'Antigripales y respiratorios', pres: 'FCO', lab: 'INTI', precio: 14, minimo: 6,
    lotes: [[20, 8.5, 700, INTI]] },
  { nombre: 'Salbutamol inhalador 100 mcg 200 dosis', tipo: 'Antigripales y respiratorios', pres: 'INH', lab: 'Genérico importado', precio: 45, minimo: 3,
    lotes: [[6, 30, 520, IMPORT]] },
  // --- Antialérgicos
  { nombre: 'Loratadina 10 mg x 10 tab.', tipo: 'Antialérgicos', pres: 'CJ', lab: 'Vita', precio: 8, porEnvase: 10, precioUnidad: 1, minimo: 30,
    lotes: [[2, 4.5, 360, INTI]] }, // stock bajo
  { nombre: 'Cetirizina jarabe 5 mg/5 ml 60 ml', tipo: 'Antialérgicos', pres: 'FCO', lab: 'Alcos', precio: 16, minimo: 5,
    lotes: [[6, 9.5, 300, INTI]] },
  { nombre: 'Clorfenamina 4 mg x 20 tab.', tipo: 'Antialérgicos', pres: 'CJ', lab: 'INTI', precio: 6, porEnvase: 20, precioUnidad: 0.4, minimo: 40,
    lotes: [] }, // agotado
  // --- Gastrointestinales
  { nombre: 'Omeprazol 20 mg x 100 cáps.', tipo: 'Gastrointestinales', pres: 'CJ', lab: 'Cofar', precio: 45, porEnvase: 100, precioUnidad: 0.6, minimo: 100,
    lotes: [[3, 28, 560, COFAR]] },
  { nombre: 'Alka-Seltzer x 12 sobres', tipo: 'Gastrointestinales', pres: 'CJ', lab: 'Bayer', precio: 30, porEnvase: 12, precioUnidad: 2.8, empaque: 'PAQUETE', minimo: 24,
    lotes: [[4, 20, 600, IMPORT]] },
  { nombre: 'Sal de frutas sobre 5 g', tipo: 'Gastrointestinales', pres: 'SOB', lab: 'Genérico importado', precio: 2.5, minimo: 20,
    lotes: [[100, 1.5, 650, IMPORT]] },
  { nombre: 'Butilescopolamina 10 mg x 20 tab.', tipo: 'Gastrointestinales', pres: 'CJ', lab: 'Delta', precio: 20, porEnvase: 20, precioUnidad: 1.2, minimo: 40,
    lotes: [[5, 12, 340, BAGO]] },
  { nombre: 'Loperamida 2 mg x 10 tab.', tipo: 'Gastrointestinales', pres: 'CJ', lab: 'IFA', precio: 7, porEnvase: 10, precioUnidad: 0.8, minimo: 20,
    lotes: [[6, 4, 30, COFAR]] }, // por vencer
  // --- Cardiovasculares y antidiabéticos (tratamientos crónicos)
  { nombre: 'Losartán 50 mg x 30 tab.', tipo: 'Cardiovasculares', pres: 'CJ', lab: 'Bagó', precio: 25, porEnvase: 30, precioUnidad: 1, minimo: 60,
    lotes: [[8, 15, 590, BAGO]] },
  { nombre: 'Enalapril 10 mg x 30 tab.', tipo: 'Cardiovasculares', pres: 'CJ', lab: 'INTI', precio: 15, porEnvase: 30, precioUnidad: 0.6, minimo: 60,
    lotes: [[6, 8.5, 450, INTI]] },
  { nombre: 'Metformina 850 mg x 30 tab.', tipo: 'Antidiabéticos', pres: 'CJ', lab: 'Cofar', precio: 18, porEnvase: 30, precioUnidad: 0.7, minimo: 60,
    lotes: [[8, 10.5, 520, COFAR]] },
  // --- Vitaminas
  { nombre: 'Vitamina C 500 mg x 100 tab. masticables', tipo: 'Vitaminas y suplementos', pres: 'FCO', lab: 'Alcos', precio: 35, porEnvase: 100, precioUnidad: 0.5, empaque: 'FRASCO', minimo: 50,
    lotes: [[3, 22, 480, INTI]] },
  { nombre: 'Complejo B inyectable 3 ml', tipo: 'Vitaminas y suplementos', pres: 'AMP', lab: 'Delta', precio: 7, minimo: 10,
    lotes: [[30, 4, 330, BAGO]] },
  { nombre: 'Sulfato ferroso jarabe 125 ml', tipo: 'Vitaminas y suplementos', pres: 'FCO', lab: 'Vita', precio: 15, minimo: 5,
    lotes: [[6, 9, 280, INTI]] },
  // --- Dermatológicos
  { nombre: 'Clotrimazol crema 1% 20 g', tipo: 'Dermatológicos', pres: 'TUB', lab: 'Terbol', precio: 12, minimo: 5,
    lotes: [[10, 7, 500, COFAR]] },
  { nombre: 'Hidrocortisona crema 1% 15 g', tipo: 'Dermatológicos', pres: 'TUB', lab: 'Alcos', precio: 14, minimo: 5,
    lotes: [[8, 8, 410, INTI]] },
  // --- Hidratación
  { nombre: 'Sales de rehidratación oral sobre 27.9 g', tipo: 'Hidratación', pres: 'SOB', lab: 'IFA', precio: 3, minimo: 20,
    lotes: [[80, 1.6, 700, COFAR]] },
  { nombre: 'Suero fisiológico 0.9% 500 ml', tipo: 'Hidratación', pres: 'FCO', lab: 'IFA', precio: 15, minimo: 10,
    lotes: [[24, 9, 600, COFAR]] },
  { nombre: 'Suero Ringer lactato 1000 ml', tipo: 'Hidratación', pres: 'FCO', lab: 'IFA', precio: 22, minimo: 6,
    lotes: [[12, 14, 600, COFAR]] },
  // --- Material de curación (sin vencimiento o con vencimiento lejano)
  { nombre: 'Alcohol medicinal 70% 1 litro', tipo: 'Material de curación', pres: 'FCO', lab: 'Genérico importado', precio: 18, minimo: 5,
    lotes: [[15, 11, null, IMPORT]] },
  { nombre: 'Agua oxigenada 10 vol. 120 ml', tipo: 'Material de curación', pres: 'FCO', lab: 'Genérico importado', precio: 6, minimo: 5,
    lotes: [[20, 3.5, 720, IMPORT]] },
  { nombre: 'Gasa estéril 10 x 10 cm x 5', tipo: 'Material de curación', pres: 'PQT', lab: 'Genérico importado', precio: 4, minimo: 20,
    lotes: [[60, 2.2, null, IMPORT]] },
  { nombre: 'Algodón hidrófilo 100 g', tipo: 'Material de curación', pres: 'PQT', lab: 'Genérico importado', precio: 8, minimo: 6,
    lotes: [[20, 4.8, null, IMPORT]] },
  { nombre: 'Venda elástica 10 cm', tipo: 'Material de curación', pres: 'UND', lab: 'Genérico importado', precio: 10, minimo: 5,
    lotes: [[15, 6, null, IMPORT]] },
  { nombre: 'Curitas x 100', tipo: 'Material de curación', pres: 'CJ', lab: 'Genérico importado', precio: 20, porEnvase: 100, precioUnidad: 0.3, empaque: 'PAQUETE', minimo: 100,
    lotes: [[3, 12, null, IMPORT]] },
  { nombre: 'Jeringa descartable 5 ml', tipo: 'Material de curación', pres: 'UND', lab: 'Genérico importado', precio: 1.5, minimo: 50,
    lotes: [[300, 0.7, 1500, IMPORT]] },
  { nombre: 'Guantes de látex talla M x 50 pares', tipo: 'Material de curación', pres: 'CJ', lab: 'Genérico importado', precio: 70, porEnvase: 50, precioUnidad: 1.5, empaque: 'PAQUETE', minimo: 50,
    lotes: [[2, 45, null, IMPORT]] },
  { nombre: 'Barbijo descartable x 50', tipo: 'Material de curación', pres: 'CJ', lab: 'Genérico importado', precio: 25, porEnvase: 50, precioUnidad: 0.8, empaque: 'PAQUETE', minimo: 50,
    lotes: [[4, 14, null, IMPORT]] },
  // --- Higiene y cuidado personal
  { nombre: 'Alcohol en gel 250 ml', tipo: 'Higiene y cuidado personal', pres: 'FCO', lab: 'Genérico importado', precio: 15, minimo: 5,
    lotes: [[12, 9, null, IMPORT]] },
  { nombre: 'Preservativos x 3', tipo: 'Higiene y cuidado personal', pres: 'CJ', lab: 'Genérico importado', precio: 12, minimo: 10,
    lotes: [[30, 7, 900, IMPORT]] },
  { nombre: 'Toallas higiénicas x 10', tipo: 'Higiene y cuidado personal', pres: 'PQT', lab: 'Genérico importado', precio: 10, minimo: 10,
    lotes: [[24, 6.5, null, IMPORT]] },
  { nombre: 'Pañal para bebé talla M x 30', tipo: 'Higiene y cuidado personal', pres: 'PQT', lab: 'Genérico importado', precio: 75, minimo: 4,
    lotes: [[8, 55, null, IMPORT]] },
];

const CLIENTES = [
  { nombre: 'María Quispe Mamani', telefono: '' },
  { nombre: 'Juan Carlos Choque', telefono: '' },
  { nombre: 'Rosa Condori', telefono: '' },
  { nombre: 'Luis Fernando Vargas', telefono: '' },
  { nombre: 'Centro de Salud Villa Esperanza', telefono: '' },
];

/** Precios sugeridos de los servicios (solo se ponen si todavía están en 0). */
const PRECIOS_SERVICIOS: Record<string, number> = {
  Consulta: 30,
  Inyectable: 5,
  'Colocación de suero': 30,
  Nebulización: 15,
  Curación: 15,
  'Retiro de puntos': 20,
  'Retiro de uña': 50,
  'Colocación de implante': 80,
  'Retiro de implante': 80,
  'Toma de presión': 3,
  'Certificado médico': 40,
  'Lavado de oído': 30,
};

const centavos = (bs: number) => Math.round(bs * 100);

/** Código EAN-13 de ejemplo: 777 + correlativo + dígito verificador. */
export function codigoEjemplo(n: number) {
  const base = `777${String(1000000 + n).padStart(9, '0')}`;
  const suma = base.split('').reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return base + ((10 - (suma % 10)) % 10);
}

/**
 * Carga la demo. Exige que la base ya tenga los datos iniciales (usuario admin) y que no
 * haya productos registrados, para no mezclar la demo con datos reales.
 */
export async function sembrarDatosDemo(prisma: PrismaClient) {
  if (!(await prisma.tienda.count({where:{rubro:'FARMACIA'}}))) throw new Error('La demo solo corresponde al rubro Farmacia');
  if ((await prisma.producto.count()) > 0) {
    throw new Error('La base ya tiene productos: la demo solo se carga en una base vacía.');
  }
  const admin = await prisma.usuario.findUnique({ where: { usuario: 'admin' } });
  if (!admin) throw new Error('Primero ejecuta "npm run preparar-base" (crea el usuario admin).');
  const claveVendedor = await hashPassword('Vendedor123');

  await prisma.$transaction(
    async (tx) => {
      // Catálogo (reutiliza lo que ya exista con el mismo nombre)
      const tipos = new Map<string, number>();
      for (const nombre of TIPOS) {
        const t = (await tx.tipo.findFirst({ where: { nombre, activo: true } })) ?? (await tx.tipo.create({ data: { nombre } }));
        tipos.set(nombre, t.id);
      }
      const presentaciones = new Map<string, number>();
      for (const [nombre, nombreCorto] of PRESENTACIONES) {
        const p =
          (await tx.presentacion.findFirst({ where: { nombreCorto, activo: true } })) ??
          (await tx.presentacion.create({ data: { nombre, nombreCorto } }));
        presentaciones.set(nombreCorto, p.id);
      }
      const labs = new Map<string, number>();
      for (const [nombre, direccion] of LABORATORIOS) {
        const l =
          (await tx.laboratorio.findFirst({ where: { nombre, activo: true } })) ??
          (await tx.laboratorio.create({ data: { nombre, direccion } }));
        labs.set(nombre, l.id);
      }
      const proveedores = new Map<string, number>();
      for (const p of PROVEEDORES) {
        const prov = (await tx.proveedor.findFirst({ where: { nombre: p.nombre, activo: true } })) ?? (await tx.proveedor.create({ data: p }));
        proveedores.set(p.nombre, prov.id);
      }

      // Productos
      const porProveedor = new Map<Proveedor, { productoId: number; unidades: number; costoUnitario: number }[]>();
      for (const [i, p] of PRODUCTOS.entries()) {
        const porTira = p.porEnvase ?? 1;
        const vendeTira = porTira > 1 && p.precioUnidad !== undefined;
        const unidades = p.lotes.reduce((s, l) => s + l[0] * porTira, 0);
        const ultimo = p.lotes.at(-1);
        const costoUnitario = ultimo ? Math.round(centavos(ultimo[1]) / porTira) : 0;
        const producto = await tx.producto.create({
          data: {
            codigo: codigoEjemplo(i + 1),
            descripcion: p.nombre,
            precioCentavos: vendeTira ? centavos(p.precioUnidad!) : centavos(p.precio),
            precioCompraCentavos: costoUnitario,
            stockMinimo: p.minimo,
            unidadesPorTira: vendeTira ? porTira : 0,
            precioTiraCentavos: vendeTira ? centavos(p.precio) : null,
            empaque: p.empaque ?? 'TIRA',
            existencia: unidades,
            tipoId: tipos.get(p.tipo)!,
            presentacionId: presentaciones.get(p.pres)!,
            farmacia:{create:{laboratorioId:labs.get(p.lab)!}},
          },
        });
        for (const lote of p.lotes) {
          const lista = porProveedor.get(lote[3]) ?? [];
          lista.push({ productoId: producto.id, unidades: lote[0] * porTira, costoUnitario: Math.round(centavos(lote[1]) / porTira) });
          porProveedor.set(lote[3], lista);
        }
      }

      // Una compra por proveedor. El stock ya quedó en el producto; la compra es el historial.
      let factura = 1520;
      for (const [proveedor, lineas] of porProveedor) {
        const total = lineas.reduce((s, l) => s + l.unidades * l.costoUnitario, 0);
        const compra = await tx.compra.create({
          data: {
            usuarioId: admin.id,
            proveedorId: proveedores.get(proveedor)!,
            documento: `F-${String(factura++).padStart(6, '0')}`,
            observacion: 'Inventario de demostración',
            totalCentavos: total,
            fecha: enDias(-7),
            detalles: { create: lineas.map((l) => ({ productoId: l.productoId, cantidad: l.unidades, costoCentavos: l.costoUnitario })) },
          },
        });
        void compra;
      }

      // Clientes frecuentes
      await tx.cliente.createMany({ data: CLIENTES });

      // Precios de los servicios (solo los que siguen en 0)
      for (const [nombre, precio] of Object.entries(PRECIOS_SERVICIOS)) {
        await tx.servicio.updateMany({ where: { nombre, precioCentavos: 0 }, data: { precioCentavos: centavos(precio) } });
      }

      // Un vendedor para probar los permisos y los turnos de caja: solo vende y registra compras
      if (!(await tx.usuario.findUnique({ where: { usuario: 'vendedor' } }))) {
        const permisos = await tx.permiso.findMany({ where: { clave: { in: ['nueva_venta', 'compras'] } } });
        await tx.usuario.create({
          data: {
            nombre: 'Vendedor Demo',
            correo: '',
            usuario: 'vendedor',
            claveHash: claveVendedor,
            permisos: { create: permisos.map((p) => ({ permisoId: p.id })) },
          },
        });
      }
    },
    { timeout: 60_000 },
  );

  const lotes = PRODUCTOS.reduce((s, p) => s + p.lotes.length, 0);
  console.log(`Demo cargada: ${PRODUCTOS.length} productos, ${lotes} lotes, ${PROVEEDORES.length} proveedores, ${CLIENTES.length} clientes.`);
  console.log('Usuario de prueba -> vendedor / Vendedor123 (solo vende y registra compras de emergencia).');
}
