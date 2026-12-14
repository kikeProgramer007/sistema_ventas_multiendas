import { describe, expect, it } from 'vitest';
import { listadoSchema, ordenListado, type Direccion } from './paginacion.js';

type OrdenPrueba = { id?: Direccion; nombre?: Direccion; cliente?: { nombre: Direccion } };
const columnas: Record<string, (d: Direccion) => OrdenPrueba> = {
  nombre: (d) => ({ nombre: d }),
  cliente: (d) => ({ cliente: { nombre: d } }),
};
const query = (o: object) => listadoSchema.parse(o);

describe('ordenListado', () => {
  it('ordena por la columna pedida y desempata por id en la misma dirección', () => {
    expect(ordenListado(query({ orden: 'nombre', dir: 'desc' }), columnas, [{ id: 'desc' }])).toEqual([{ nombre: 'desc' }, { id: 'desc' }]);
    expect(ordenListado(query({ orden: 'cliente' }), columnas, [{ id: 'desc' }])).toEqual([{ cliente: { nombre: 'asc' } }, { id: 'asc' }]);
  });

  it('sin orden, o con una columna que no está permitida, usa el orden predeterminado', () => {
    const predeterminado: OrdenPrueba[] = [{ id: 'desc' }];
    expect(ordenListado(query({}), columnas, predeterminado)).toBe(predeterminado);
    expect(ordenListado(query({ orden: 'claveHash' }), columnas, predeterminado)).toBe(predeterminado);
    expect(ordenListado(query({ orden: 'constructor' }), columnas, predeterminado)).toBe(predeterminado);
  });

  it('rechaza una dirección que no sea asc o desc', () => {
    expect(() => query({ dir: 'arriba' })).toThrow();
  });
});
