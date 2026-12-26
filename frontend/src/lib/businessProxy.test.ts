import { describe, expect, it } from 'vitest';
import { backendBusinessPath } from './businessProxy';

describe('backendBusinessPath', () => {
  it('abre el tablero, el resumen y las escrituras de pedidos', () => {
    expect(backendBusinessPath('GET', undefined)).toBe('/businesses/me');
    expect(backendBusinessPath('GET', ['summary'])).toBe('/businesses/me/summary');
    expect(backendBusinessPath('POST', [])).toBe('/businesses/me');
    expect(backendBusinessPath('POST', ['status'])).toBe('/businesses/me/status');
    expect(backendBusinessPath('POST', ['collections'])).toBe('/businesses/me/collections');
  });

  it('cierra todo lo demás', () => {
    expect(backendBusinessPath('GET', ['status'])).toBeNull();
    expect(backendBusinessPath('POST', ['summary'])).toBeNull();
    expect(backendBusinessPath('POST', ['cash'])).toBeNull();
    expect(backendBusinessPath('DELETE', [])).toBeNull();
    expect(backendBusinessPath('GET', ['..', 'groups'])).toBeNull();
    expect(backendBusinessPath('GET', ['products', 'x', 'photo'])).toBeNull();
  });
});
