import { allocateSale } from './sale-allocation';
it('distribuye centavos sin sobrepasar saldos y desempata de forma estable', () => {
  expect(allocateSale(2, [1, 1, 1])).toEqual([1, 1, 0]);
  expect(allocateSale(501, [200, 1800])).toEqual([50, 451]);
  expect(allocateSale(0, [0, 0])).toEqual([0, 0]);
  expect(() => allocateSale(11, [5, 5])).toThrow();
  const big = [99999999999, 100000000000, 0];
  expect(allocateSale(199999999998, big)).toEqual([
    99999999999, 99999999999, 0,
  ]);
});
