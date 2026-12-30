import { remainingDebt } from './debt-payment';

it('separa el pago total del abono hasta el último centavo', () => {
  expect(remainingDebt('expense', '1280.00', 300, 1280)).toBe(980);
  expect(remainingDebt('expense', '12.32', 12.31, 12.32)).toBe(0.01);
  expect(remainingDebt('expense', '0.01', 0.01, 0.01)).toBe(0);
});

it('rechaza el reintento con saldo anterior, los excesos y los ingresos', () => {
  expect(() => remainingDebt('expense', '980.00', 300, 1280)).toThrow('cambió');
  expect(() => remainingDebt('expense', '980.00', 980.01, 980)).toThrow('superar');
  expect(() => remainingDebt('income', '100', 50, 100)).toThrow('deuda');
});
