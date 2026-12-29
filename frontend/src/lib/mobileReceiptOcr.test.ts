import { expect, it } from 'vitest';
import { amountRegion, verifyStrip } from './mobileReceiptOcr';

function layout(...lines: string[]) {
  return lines.map((text, i) => ['5', 1, 1, 1, i, 1, 50, 100 * i, 100, 40, 97, text].join('\t')).join('\n');
}

it('recorta la línea del importe conservando margen, sin saldo ni comisión', () => {
  expect(amountRegion(layout('Valor transferido', 'USD 1.234,56', 'Comisión $0.40', 'Saldo $9,000.00'), 500))
    .toEqual({ amount: 1234.56, top: 90, height: 60, inferred: false });
});

it('evita recortes ambiguos, sin importe o fuera de la foto', () => {
  expect(amountRegion(layout('Monto $20.00', 'Monto $30.00'), 200)).toBeNull();
  expect(amountRegion(layout('Saldo $20.00'), 200)).toBeNull();
  expect(amountRegion(layout('Monto $20.00'), 30)).toBeNull();
});

it.each(['S25,70', '$S25,70', 'S 25,70'])('verifica el símbolo de %s en el recorte', label => {
  const region = amountRegion(layout(label), 100)!;
  expect(region.inferred).toBe(true);
  expect(verifyStrip('$ 25,70', region)).toBe(true);
  for (const text of ['25,70', '$5 25,70', 'S25,70', '$525,70', '$25,10', '']) {
    expect(verifyStrip(text, region)).toBe(false);
  }
});

it('no transforma una S dentro de una referencia o un saldo', () => {
  expect(amountRegion(layout('Saldo S20,00', 'Referencia S25,00'), 300)).toBeNull();
  expect(amountRegion(layout('S25,00', '$30,00'), 300)).toBeNull();
});
