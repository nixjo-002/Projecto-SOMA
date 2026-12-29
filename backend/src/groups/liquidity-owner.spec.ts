import { assertSameOwner } from './liquidity-owner';

const a = { owner_id: '1', description: 'Pasajes' };
const b = { owner_id: '2', description: 'Pasajes' };
const old = { owner_id: null, description: 'Pasajes' };
it('permite conceptos distintos de una persona', () => {
  expect(() =>
    assertSameOwner([a, { ...a, description: 'Materiales' }]),
  ).not.toThrow();
});
it('separa responsables y registros anteriores al bloquear un pago', () => {
  expect(() => assertSameOwner([a, b])).toThrow();
  expect(() => assertSameOwner([a, old])).toThrow();
  expect(() =>
    assertSameOwner([old, { ...old, description: ' pasajes ' }]),
  ).not.toThrow();
  expect(() =>
    assertSameOwner([old, { ...old, description: 'Materiales' }]),
  ).toThrow();
});
