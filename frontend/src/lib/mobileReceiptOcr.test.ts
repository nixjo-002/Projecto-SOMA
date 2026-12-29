import { expect, it } from 'vitest';
import { amountRegion } from './mobileReceiptOcr';

function layout(...lines: string[]) {
  return lines.map((text, i) => ['5', 1, 1, 1, i, 1, 50, 100 * i, 100, 40, 97, text].join('\t')).join('\n');
}

it('recorta la línea del importe conservando margen, sin saldo ni comisión', () => {
  expect(amountRegion(layout('Valor transferido', 'USD 1.234,56', 'Comisión $0.40', 'Saldo $9,000.00'), 500))
    .toEqual({ amount: 1234.56, top: 90, height: 60 });
});

it('evita recortes ambiguos, sin importe o fuera de la foto', () => {
  expect(amountRegion(layout('Monto $20.00', 'Monto $30.00'), 200)).toBeNull();
  expect(amountRegion(layout('Saldo $20.00'), 200)).toBeNull();
  expect(amountRegion(layout('Monto $20.00'), 30)).toBeNull();
});
