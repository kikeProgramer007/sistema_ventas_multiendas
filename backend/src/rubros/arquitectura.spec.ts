import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * Regla de dependencias entre la parte común y los rubros (ver rubros/contrato.ts).
 * Si esta prueba falla, alguien hizo que el código común importe un rubro concreto:
 * mueve esa lógica detrás del contrato `Rubro` en lugar de agregar una excepción.
 */
const SRC = join(import.meta.dirname, '..');
const COMUNES = ['comercial', 'sistema', 'core', 'shared'];
const RUBRO_CONCRETO = /from\s+'[^']*rubros\/(farmacia|repuestos)\//;

function archivos(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return ruta.endsWith('.ts') ? [ruta] : [];
  });
}

const relativo = (ruta: string) => relative(SRC, ruta).split(sep).join('/');

describe('dependencias entre la parte común y los rubros', () => {
  it('comercial, sistema, core y shared no importan rubros concretos', () => {
    const infractores = COMUNES.flatMap((c) => archivos(join(SRC, c)))
      .filter((ruta) => RUBRO_CONCRETO.test(readFileSync(ruta, 'utf8')))
      .map(relativo);
    expect(infractores).toEqual([]);
  });

  it('un rubro no importa a otro rubro', () => {
    for (const [propio, ajeno] of [
      ['farmacia', 'repuestos'],
      ['repuestos', 'farmacia'],
    ]) {
      const infractores = archivos(join(SRC, 'rubros', propio))
        .filter((ruta) => new RegExp(`from\\s+'[^']*rubros/${ajeno}/`).test(readFileSync(ruta, 'utf8')) || readFileSync(ruta, 'utf8').includes(`'../${ajeno}/`))
        .map(relativo);
      expect(infractores).toEqual([]);
    }
  });

  it('solo rubros/index.ts y rubros/modulos.ts conocen la lista de rubros', () => {
    const fuera = archivos(join(SRC, 'rubros'))
      .filter((ruta) => !/rubros[\\/](farmacia|repuestos)[\\/]/.test(ruta))
      .filter((ruta) => RUBRO_CONCRETO.test(readFileSync(ruta, 'utf8')) || /from\s+'\.\/(farmacia|repuestos)\//.test(readFileSync(ruta, 'utf8')))
      .map(relativo)
      .sort();
    expect(fuera).toEqual(['rubros/index.ts', 'rubros/modulos.ts']);
  });
});
