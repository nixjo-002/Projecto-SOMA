import {
  evenLighting,
  retryTable,
  damagedTable,
  invoiceRows,
  removeRules,
  hasHorizontalRules,
} from './invoice-layout';

it('removes crossing table rules without changing the original or short strokes', () => {
  const header = Buffer.from('P5\n500 500\n255\n');
  const gray = Buffer.alloc(250000, 255);
  gray.fill(0, 5000, 5500);
  for (let i = 0; i < 500; i++) gray[i * 500 + 20] = 0;
  gray.fill(0, 6000, 6008);
  const image = Buffer.concat([header, gray]);
  const clean = removeRules(image).subarray(header.length);
  expect(clean[5020]).toBe(255);
  expect(clean[2020]).toBe(255);
  expect(clean[6002]).toBe(0);
  expect(image[header.length + 5020]).toBe(0);
  expect(removeRules(header)).toBe(header);
});
it('groups sparse words by position even when OCR reads each column separately', () => {
  const word = (x: number, y: number, t: string) =>
    [5, 1, 1, 1, 1, 1, x, y, 60, 18, 92, t].join('\t');
  const tsv = [
    word(300, 71, '1.00'),
    word(10, 40, 'HARINA'),
    word(10, 72, 'PAN'),
    word(300, 38, '2.50'),
  ].join('\n');
  expect(invoiceRows(tsv)).toBe('HARINA 2.50\nPAN 1.00');
});

it('keeps straight tables at their native angle', () => {
  const b = Buffer.concat([
    Buffer.from('P5\n500 500\n255\n'),
    Buffer.alloc(250000, 255),
  ]);
  expect(hasHorizontalRules(b)).toBe(false);
  b.fill(0, 1000, 3000);
  expect(hasHorizontalRules(b)).toBe(true);
});

it('isolates the damaged product grid from issuer, customer and totals', () => {
  const header = 'FACTURA\nCliente\nCantidad Descripción Precio Total\n';
  const footer = '\nForma de Pago\nVALOR TOTAL 2.50';
  expect(retryTable(header + '001 1.00 HARINA 2.50 0.00 2.50' + footer)).toBe(
    false,
  );
  const text = header + '00 HARINA 2.50 0.00 2.50' + footer;
  expect(retryTable(text)).toBe(true);
  expect(damagedTable(text)).toBe('00 HARINA 2.50 0.00 2.50');
  expect(retryTable('VALOR TOTAL 2.50')).toBe(false);
});

it('balances a shadow crossing the paper without erasing ink or altering the input', () => {
  const header = Buffer.from('P5\n400 400\n255\n');
  const pixels = Buffer.alloc(400 * 400, 240);
  const image = Buffer.concat([header, pixels]);
  expect(evenLighting(image)).toBe(image);
  for (let i = 0; i < pixels.length; i++)
    pixels[i] = Math.round(95 + (i % 400) * 0.37);
  pixels[400 * 121 + 123] = 28;
  const shaded = Buffer.concat([header, pixels]);
  const result = evenLighting(shaded).subarray(header.length);
  expect(result[400 * 121 + 123]).toBeLessThan(50);
  expect(result[400 * 120 + 123]).toBeGreaterThan(240);
  expect(result[400 * 120 + 333]).toBeGreaterThan(240);
  expect(shaded[header.length]).toBe(95);
  expect(evenLighting(header)).toBe(header);
});
