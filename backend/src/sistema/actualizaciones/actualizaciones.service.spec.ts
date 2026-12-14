import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { EventosGateway } from '../../core/eventos/eventos.gateway.js';
import { ActualizacionesService } from './actualizaciones.service.js';

const emitir = vi.fn();
const consulta = vi.fn();
let servicio: ActualizacionesService;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('ACTUALIZACIONES_AUTOMATICAS', 'true');
  vi.stubEnv('FARMACIA_VERSION', '2.3.0');
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  vi.stubGlobal('fetch', consulta);
  servicio = new ActualizacionesService({ emitir } as unknown as EventosGateway);
});
afterEach(() => {
  servicio.onModuleDestroy();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  consulta.mockReset();
  emitir.mockReset();
});

it('consulta a los 15 segundos, espacia las consultas y solo emite cambios', async () => {
  consulta.mockImplementation(() => Response.json({ version: '2.3.3' }));
  servicio.onModuleInit();
  await vi.advanceTimersByTimeAsync(14_999);
  expect(consulta).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(emitir).toHaveBeenCalledWith('version:actualizada', {});
  await vi.advanceTimersByTimeAsync(914_999);
  expect(consulta).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(consulta).toHaveBeenCalledTimes(2);
  expect(emitir).toHaveBeenCalledTimes(1);
  consulta.mockResolvedValueOnce(Response.json({ version: null }));
  await Promise.all([servicio.revisar(), servicio.revisar()]);
  expect(consulta).toHaveBeenCalledTimes(3);
  expect(emitir).toHaveBeenCalledTimes(2);
  expect(servicio.estado().nueva).toBeNull();
});

it('aumenta la espera al fallar, la reinicia al recuperar internet y se detiene al cerrar', async () => {
  consulta.mockRejectedValue(new Error('sin conexión'));
  servicio.onModuleInit();
  await vi.advanceTimersByTimeAsync(15_000);
  for (const minutos of [1, 2, 4, 8, 15, 15]) {
    const antes = consulta.mock.calls.length;
    await vi.advanceTimersByTimeAsync(minutos * 60_000 + 14_999);
    expect(consulta).toHaveBeenCalledTimes(antes);
    await vi.advanceTimersByTimeAsync(1);
    expect(consulta).toHaveBeenCalledTimes(antes + 1);
  }
  consulta.mockResolvedValueOnce(Response.json({ version: '2.3.3' }));
  await vi.advanceTimersByTimeAsync(915_000);
  await vi.advanceTimersByTimeAsync(915_000);
  await vi.advanceTimersByTimeAsync(75_000);
  expect(consulta).toHaveBeenCalledTimes(10);
  expect(servicio.estado().nueva?.version).toBe('2.3.3');
  servicio.onModuleDestroy();
  await vi.advanceTimersByTimeAsync(1_000_000);
  expect(consulta).toHaveBeenCalledTimes(10);
});
