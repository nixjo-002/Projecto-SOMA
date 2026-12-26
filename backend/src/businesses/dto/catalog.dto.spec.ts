import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CartDto } from './catalog.dto';

const line = { product: randomUUID(), quantity: 1 };
function errors(items: unknown) {
  return validateSync(
    plainToInstance(CartDto, {
      id: randomUUID(),
      version: 2,
      name: 'Sara',
      phone: '0990000001',
      delivery: '2090-01-01T16:30',
      notes: '',
      items,
    }),
    { whitelist: true, forbidNonWhitelisted: true },
  );
}
it('valida cada producto del carrito y rechaza precios del navegador', () => {
  expect(errors([line, { ...line, product: randomUUID() }])).toHaveLength(0);
  for (const items of [
    [],
    [null],
    [line, line],
    [{ ...line, price: 1 }],
    [{ ...line, quantity: 1.5 }],
    [{ ...line, quantity: 0 }],
    Array.from({ length: 31 }, () => ({ ...line, product: randomUUID() })),
  ]) {
    expect(errors(items).length).toBeGreaterThan(0);
  }
});
