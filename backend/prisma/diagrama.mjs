// Genera docs/base-de-datos.mmd (diagrama entidad-relación en Mermaid) desde prisma/schema.prisma.
// Uso: npm run diagrama-db   (volver a correrlo después de cada migración)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const raiz = resolve(import.meta.dirname, '..', '..');
const esquema = readFileSync(resolve(import.meta.dirname, 'schema.prisma'), 'utf8');
const destino = resolve(raiz, 'docs', 'base-de-datos.mmd');

// Tablas propias de cada rubro; el resto es común a todos.
const RUBROS = {
  farmacia: ['laboratorio', 'producto_farmacia'],
  repuestos: [
    'producto_repuesto',
    'referencia_repuesto',
    'aplicacion_vehicular',
    'marca',
    'ubicacion',
    'marca_vehiculo',
    'modelo_vehiculo',
    'version_vehiculo',
  ],
};
const grupo = (tabla) => Object.keys(RUBROS).find((r) => RUBROS[r].includes(tabla)) ?? 'comun';

const TIPOS = { Int: 'int', String: 'text', Boolean: 'bool', DateTime: 'datetime', Bytes: 'blob', Float: 'real', BigInt: 'bigint', Decimal: 'decimal', Json: 'json' };

// 1) Modelos y enums
const modelos = [];
const enums = new Set([...esquema.matchAll(/^enum (\w+)/gm)].map((m) => m[1]));
for (const m of esquema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
  const [, nombre, cuerpo] = m;
  const lineas = cuerpo.split('\n').map((l) => l.replace(/\/\/.*$/, '').trim()).filter(Boolean);
  const tabla = cuerpo.match(/@@map\("([^"]+)"\)/)?.[1] ?? nombre;
  const idCompuesto = (cuerpo.match(/@@id\(\[([^\]]+)\]\)/)?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const unicos = new Set();
  for (const u of cuerpo.matchAll(/@@unique\(\[([^\]]+)\]/g)) {
    const campos = u[1].split(',').map((s) => s.trim());
    if (campos.length === 1) unicos.add(campos[0]);
  }
  const campos = [];
  for (const l of lineas) {
    if (l.startsWith('@@')) continue;
    const [campo, tipoBruto] = l.split(/\s+/);
    if (!tipoBruto) continue;
    campos.push({ campo, tipoBruto, attrs: l.slice(l.indexOf(tipoBruto) + tipoBruto.length) });
  }
  modelos.push({ nombre, tabla, campos, idCompuesto, unicos });
}
const porModelo = new Map(modelos.map((m) => [m.nombre, m]));
const columna = (m, campo) => m.campos.find((c) => c.campo === campo)?.attrs.match(/@map\("([^"]+)"\)/)?.[1] ?? campo;

// 2) Relaciones (lado que tiene la FK) y columnas que son FK
const relaciones = [];
const fks = new Map(); // tabla -> Set(campo)
for (const m of modelos) {
  for (const c of m.campos) {
    const r = c.attrs.match(/@relation\((?:"[^"]*",\s*)?fields:\s*\[([^\]]+)\]/);
    if (!r) continue;
    const destinoModelo = porModelo.get(c.tipoBruto.replace(/[?[\]]/g, ''));
    if (!destinoModelo) continue;
    const campos = r[1].split(',').map((s) => s.trim());
    for (const f of campos) (fks.get(m.tabla) ?? fks.set(m.tabla, new Set()).get(m.tabla)).add(f);
    const opcional = c.tipoBruto.endsWith('?');
    // Uno a uno si la FK es la clave primaria o es única.
    const unoAUno = campos.length === 1 && (m.idCompuesto.length === 0 ? /@id\b|@unique\b/.test(m.campos.find((x) => x.campo === campos[0])?.attrs ?? '') || m.unicos.has(campos[0]) : false);
    const izquierda = opcional ? '|o' : '||';
    const derecha = unoAUno ? 'o|' : 'o{';
    relaciones.push(`    ${destinoModelo.tabla} ${izquierda}--${derecha} ${m.tabla} : "${campos.map((f) => columna(m, f)).join(', ')}"`);
  }
}

// 3) Entidades
const entidad = (m) => {
  const filas = [];
  for (const c of m.campos) {
    const base = c.tipoBruto.replace(/[?[\]]/g, '');
    if (porModelo.has(base) || c.tipoBruto.endsWith('[]')) continue; // campo de relación, no columna
    const tipo = TIPOS[base] ?? (enums.has(base) ? 'text' : base.toLowerCase());
    const marcas = [];
    if (/@id\b/.test(c.attrs) || m.idCompuesto.includes(c.campo)) marcas.push('PK');
    if (fks.get(m.tabla)?.has(c.campo)) marcas.push('FK');
    if (/@unique\b/.test(c.attrs) || m.unicos.has(c.campo)) marcas.push('UK');
    const nulo = c.tipoBruto.endsWith('?') ? ' "nullable"' : '';
    filas.push(`        ${tipo} ${columna(m, c.campo)}${marcas.length ? ' ' + marcas.join(',') : ''}${nulo}`);
  }
  return [`    ${m.tabla} {`, ...filas, '    }'].join('\n');
};

const TITULOS = { comun: 'COMÚN (todos los rubros)', farmacia: 'RUBRO FARMACIA', repuestos: 'RUBRO REPUESTOS' };
const secciones = Object.keys(TITULOS).map((g) => {
  const deGrupo = modelos.filter((m) => grupo(m.tabla) === g);
  return { g, deGrupo, texto: [`    %% ───── ${TITULOS[g]}: ${deGrupo.length} tablas ─────`, ...deGrupo.map(entidad)].join('\n') };
});

const fecha = new Date().toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
const salida = `%% Sistema de venta multirrubro (BITSYS) - estructura de la base de datos (SQLite, Prisma 7)
%% Generado con "npm run diagrama-db" desde backend/prisma/schema.prisma el ${fecha} (${modelos.length} tablas, sin _prisma_migrations).
%% No editar a mano: cambiar schema.prisma y volver a generar.
%% Nombres reales de tablas y columnas. PK = clave primaria, FK = clave foránea, UK = única.
%% Dinero en centavos (enteros): Bs 10.50 = 1050. Borrado lógico con "activo" + "eliminado_en".
%% Colores: gris = común · verde = solo Farmacia · naranja = solo Repuestos.
%% Relaciones:  ||--o{  uno a muchos (obligatoria)   |o--o{  uno a muchos (opcional, FK nullable)
%%              ||--o|  uno a uno                    |o--o|  uno a uno (opcional)
erDiagram
${relaciones.join('\n')}

${secciones.map((s) => s.texto).join('\n\n')}

    classDef comun fill:#f4f4f4,stroke:#888
    classDef farmacia fill:#e3f4e1,stroke:#3c8d2f
    classDef repuestos fill:#fdebd3,stroke:#d9822b
${secciones.filter((s) => s.deGrupo.length).map((s) => `    class ${s.deGrupo.map((m) => m.tabla).join(',')} ${s.g}`).join('\n')}
`;
writeFileSync(destino, salida);
console.log(`docs/base-de-datos.mmd: ${modelos.length} tablas, ${relaciones.length} relaciones (${secciones.map((s) => `${s.g} ${s.deGrupo.length}`).join(', ')})`);
