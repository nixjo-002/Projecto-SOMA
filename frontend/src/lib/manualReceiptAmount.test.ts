import { describe, expect, it } from 'vitest';
import { parseManualAmount, suggestReceiptAmount } from './manualReceiptAmount';

describe('comprobante manual', () => {
  it.each([
    ['Monto enviado $20.00\nComisión $0.45\nTotal debitado $20.45\nSaldo disponible $700.00', 20],
    ['Valor transferido\nUSD 1.234,56\nCosto\n$0.40', 1234.56],
    ['Transferencia $1,234.56', 1234.56],
    ['Efectivo. .: 108.85', 108.85],
    ['Monto $0,01', 0.01],
    ['$50.00\nMonto 50,00', 50],
  ] as const)('sugiere el principal de %s', (text, amount) => {
    expect(suggestReceiptAmount(text)).toBe(amount);
  });

  it.each([
    '$50.00\n$80.00', 'Saldo disponible\n$900.00', 'Comisión USD 0.40',
    'Monto 28.12.2026', 'Referencia 123.45', 'Monto $1 234,56',
    'Monto $1.234', 'Monto -$24.50', 'Total debitado $12.50', '$0.00',
  ])('pide revisión para %s', text => expect(suggestReceiptAmount(text)).toBeUndefined());

  it('permite corregir centavos sin redondear ni admitir exponentes', () => {
    expect(parseManualAmount('12,5')).toBe(12.5);
    expect(parseManualAmount('12.05')).toBe(12.05);
    for (const value of ['', '0', '-2', '1e3', '2,555', '1.2.3']) {
      expect(parseManualAmount(value)).toBeUndefined();
    }
  });
});
