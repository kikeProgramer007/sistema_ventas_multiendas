// Ofusca el código del sistema dentro del paquete del instalador (no toca el proyecto).
// Lo ejecuta instalador\empaquetar.ps1 después de copiar los archivos compilados:
//
//   node backend/scripts/ofuscar-paquete.mjs <carpeta dist del backend> <carpeta assets del frontend>
//
// - Backend: cada .js de tu código queda ofuscado (nombres sin sentido, textos codificados).
//   Se borran los .map y .d.ts, que permiten reconstruir el código original.
//   El cliente de Prisma (dist/generated) es código generado, no se ofusca.
// - Frontend: ya va minificado; se le aplica una ofuscación ligera (rápida, sin afectar la velocidad).
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import JavaScriptObfuscator from 'javascript-obfuscator';

const [distBackend, assetsFrontend] = process.argv.slice(2);
if (!distBackend) {
  console.error('Uso: node ofuscar-paquete.mjs <dist del backend> [assets del frontend]');
  process.exit(1);
}

// Sin "control flow flattening" ni código muerto: protegen poco más y hacen el sistema más lento.
const comun = {
  compact: true,
  simplify: true,
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: true, // también los nombres de primer nivel (los exportados se conservan: son los que usan los imports)
  stringArray: true,
  stringArrayEncoding: ['base64'],
  stringArrayThreshold: 0.75,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  transformObjectKeys: false, // las claves de objetos son la API (JSON, Prisma, Zod): no se tocan
  controlFlowFlattening: false,
  deadCodeInjection: false,
  selfDefending: false,
  debugProtection: false,
  sourceMap: false,
  unicodeEscapeSequence: false,
};
const OPCIONES_BACKEND = { ...comun, target: 'node', stringArrayThreshold: 1 };
const OPCIONES_FRONTEND = { ...comun, target: 'browser', stringArrayThreshold: 0.5 };

function archivos(carpeta, filtro, excluir = () => false) {
  const lista = [];
  for (const nombre of readdirSync(carpeta)) {
    const ruta = join(carpeta, nombre);
    if (excluir(ruta)) continue;
    if (statSync(ruta).isDirectory()) lista.push(...archivos(ruta, filtro, excluir));
    else if (filtro(nombre)) lista.push(ruta);
  }
  return lista;
}

function ofuscar(lista, opciones, base) {
  let antes = 0, despues = 0;
  for (const ruta of lista) {
    const codigo = readFileSync(ruta, 'utf8');
    try {
      const resultado = JavaScriptObfuscator.obfuscate(codigo, opciones).getObfuscatedCode();
      writeFileSync(ruta, resultado);
      antes += codigo.length;
      despues += resultado.length;
    } catch (e) {
      throw new Error(`No se pudo ofuscar ${relative(base, ruta)}: ${e.message}`);
    }
  }
  return { antes, despues };
}

const kb = (n) => `${Math.round(n / 1024)} KB`;

// Backend
const generado = join(distBackend, 'generated');
const sobrantes = archivos(distBackend, (n) => n.endsWith('.map') || n.endsWith('.d.ts') || n === 'tsconfig.build.tsbuildinfo');
sobrantes.forEach((r) => rmSync(r));
const js = archivos(distBackend, (n) => n.endsWith('.js'), (r) => r === generado);
const b = ofuscar(js, OPCIONES_BACKEND, distBackend);
console.log(`Backend: ${js.length} archivos ofuscados (${kb(b.antes)} -> ${kb(b.despues)}), ${sobrantes.length} .map/.d.ts quitados`);

// Frontend
if (assetsFrontend) {
  const mapas = archivos(assetsFrontend, (n) => n.endsWith('.map'));
  mapas.forEach((r) => rmSync(r));
  const jsf = archivos(assetsFrontend, (n) => n.endsWith('.js'));
  const f = ofuscar(jsf, OPCIONES_FRONTEND, assetsFrontend);
  console.log(`Frontend: ${jsf.length} archivos ofuscados (${kb(f.antes)} -> ${kb(f.despues)})`);
}
