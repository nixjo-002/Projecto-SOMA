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

  it('abre la gestión de una venta solo por POST', () => {
    for (const route of ['sale-payment', 'sale-status', 'sale-receipt', 'sale-book', 'sale-preview']) {
      expect(backendBusinessPath('POST', [route])).toBe('/businesses/me/' + route);
      expect(backendBusinessPath('GET', [route])).toBeNull();
    }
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
    for (const route of ['catalog-share', 'catalog-delete']) expect(backendBusinessPath('POST', [route])).toBeNull();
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

  it('abre la caja y el informe de un mes válido', () => {
    expect(backendBusinessPath('POST', ['cash'])).toBe('/businesses/me/cash');
    expect(backendBusinessPath('GET', ['cash'])).toBeNull();
    expect(backendBusinessPath('POST', ['link-expense'])).toBe('/businesses/me/link-expense');
    expect(backendBusinessPath('GET', ['link-expense'])).toBeNull();
    expect(backendBusinessPath('POST', ['counter-cart'])).toBe('/businesses/me/counter-cart');
    expect(backendBusinessPath('POST', ['stock-batch'])).toBe('/businesses/me/stock-batch');
    expect(backendBusinessPath('GET', ['insights', '2026-12'])).toBe('/businesses/me/insights/2026-12');
    for (const month of ['2026-13', '2026-00', '1999-12', '2026-1', '2026-12/x']) expect(backendBusinessPath('GET', ['insights', ...month.split('/')])).toBeNull();
    expect(backendBusinessPath('POST', ['insights', '2026-12'])).toBeNull();
  });

  it('abre la tienda local, su biblioteca y sus métricas', () => {
    expect(backendBusinessPath('GET', ['catalog'])).toBe('/businesses/me/catalog');
    for (const route of ['catalog', 'catalog-media', 'catalog-image', 'catalog-stats', 'catalog-offer']) expect(backendBusinessPath('POST', [route])).toBe('/businesses/me/' + route);
    expect(backendBusinessPath('GET', ['catalog-media'])).toBeNull();
  });

  it('abre la bandeja, la venta conjunta y la fecha de pago acordada', () => {
    for (const route of ['review', 'sale-preview', 'sale-book', 'payment-due']) expect(backendBusinessPath('POST', [route])).toBe('/businesses/me/' + route);
    expect(backendBusinessPath('GET', ['review'])).toBeNull();
  });
});
