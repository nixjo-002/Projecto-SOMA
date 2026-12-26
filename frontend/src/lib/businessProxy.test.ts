import { describe, expect, it } from 'vitest';
import { backendBusinessPath, businessBodyAllowed } from './businessProxy';

describe('backendBusinessPath', () => {
  it('abre el tablero, el resumen y las escrituras de pedidos', () => {
    expect(backendBusinessPath('GET', undefined)).toBe('/businesses/me');
    expect(backendBusinessPath('GET', ['summary'])).toBe('/businesses/me/summary');
    expect(backendBusinessPath('POST', [])).toBe('/businesses/me');
    expect(backendBusinessPath('POST', ['status'])).toBe('/businesses/me/status');
    expect(backendBusinessPath('POST', ['collections'])).toBe('/businesses/me/collections');
  });

  it('abre la preparación con inventario solo para escribir', () => {
    for (const route of ['preview', 'produce', 'finish']) {
      expect(backendBusinessPath('POST', [route])).toBe('/businesses/me/' + route);
      expect(backendBusinessPath('GET', [route])).toBeNull();
    }
  });

  it('abre compra, baja y mínimo del inventario', () => {
    for (const route of ['purchase', 'discard', 'minimum']) {
      expect(backendBusinessPath('POST', [route])).toBe('/businesses/me/' + route);
      expect(backendBusinessPath('GET', [route])).toBeNull();
    }
  });

  it('abre la gestión de una venta, no su creación', () => {
    for (const route of ['sale-payment', 'sale-status', 'sale-receipt']) {
      expect(backendBusinessPath('POST', [route])).toBe('/businesses/me/' + route);
      expect(backendBusinessPath('GET', [route])).toBeNull();
    }
    expect(backendBusinessPath('POST', ['sale-book'])).toBeNull();
    expect(backendBusinessPath('POST', ['sale-preview'])).toBeNull();
  });

  it('cierra todo lo demás', () => {
    expect(backendBusinessPath('GET', ['status'])).toBeNull();
    expect(backendBusinessPath('POST', ['summary'])).toBeNull();
    expect(backendBusinessPath('DELETE', [])).toBeNull();
    expect(backendBusinessPath('GET', ['..', 'groups'])).toBeNull();
    expect(backendBusinessPath('GET', ['products', 'x', 'photo'])).toBeNull();
  });

  it('abre registrar precios y recetas, y leer la foto y el costo de una receta', () => {
    const id = '8632a904-1111-4222-8333-944455556666';
    expect(backendBusinessPath('POST', ['offers'])).toBe('/businesses/me/offers');
    expect(backendBusinessPath('POST', ['recipes'])).toBe('/businesses/me/recipes');
    expect(backendBusinessPath('GET', ['recipes', id, 'photo'])).toBe(`/businesses/me/recipes/${id}/photo`);
    expect(backendBusinessPath('GET', ['recipes', id, 'cost'])).toBe(`/businesses/me/recipes/${id}/cost`);
    expect(backendBusinessPath('GET', ['recipes', id, 'cost', '13'])).toBe(`/businesses/me/recipes/${id}/cost/13`);
    expect(backendBusinessPath('GET', ['recipes', id, 'cost', '0'])).toBeNull();
    expect(backendBusinessPath('GET', ['recipes', '..', 'cost'])).toBeNull();
    expect(backendBusinessPath('POST', ['recipes', id, 'photo'])).toBeNull();
  });

  it('abre productos, su foto, vincular receta y cotizar', () => {
    const id = '937ad4d6-1111-4222-8333-944455556666';
    expect(backendBusinessPath('POST', ['products'])).toBe('/businesses/me/products');
    expect(backendBusinessPath('POST', ['quotes'])).toBe('/businesses/me/quotes');
    expect(backendBusinessPath('GET', ['products', id, 'photo'])).toBe(`/businesses/me/products/${id}/photo`);
    expect(backendBusinessPath('POST', ['products', id, 'link'])).toBe(`/businesses/me/products/${id}/link`);
    expect(backendBusinessPath('GET', ['products', id, 'link'])).toBeNull();
    expect(backendBusinessPath('POST', ['products', id, 'photo'])).toBeNull();
    expect(backendBusinessPath('POST', ['products', 'x', 'link'])).toBeNull();
    for (const route of ['catalog', 'catalog-offer', 'catalog-media', 'review']) expect(backendBusinessPath('POST', [route])).toBeNull();
  });

  it('abre clientes, crear y reprogramar pedidos, solo por POST', () => {
    for (const route of ['customers', 'orders', 'reschedule']) {
      expect(backendBusinessPath('POST', [route])).toBe('/businesses/me/' + route);
      expect(backendBusinessPath('GET', [route])).toBeNull();
    }
  });

  it('abre órdenes de compra y la ficha del proveedor, solo por POST', () => {
    for (const route of ['supply', 'receive', 'supplier', 'contact']) {
      expect(backendBusinessPath('POST', [route])).toBe('/businesses/me/' + route);
      expect(backendBusinessPath('GET', [route])).toBeNull();
    }
  });

  it('de la Caja solo deja pasar el abono a una cuenta', () => {
    expect(backendBusinessPath('POST', ['cash'])).toBe('/businesses/me/cash');
    expect(backendBusinessPath('GET', ['cash'])).toBeNull();
    expect(businessBodyAllowed(['cash'], JSON.stringify({ sequence: 3, kind: 'payment', label: 'x', cents: 200, bill: 2 }))).toBe(true);
    for (const kind of ['expense', 'bill', 'deposit', 'withdrawal', 'close']) expect(businessBodyAllowed(['cash'], JSON.stringify({ sequence: 3, kind, label: 'x', cents: 200, bill: 2 }))).toBe(false);
    expect(businessBodyAllowed(['cash'], JSON.stringify({ sequence: 3, kind: 'payment', label: 'x', cents: 200 }))).toBe(false);
    expect(businessBodyAllowed(['cash'], 'no es json')).toBe(false);
    expect(businessBodyAllowed(['purchase'], 'cualquier cosa')).toBe(true);
  });
});
