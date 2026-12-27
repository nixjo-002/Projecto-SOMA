import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { OrderDto } from './orders.dto';

const input = {
  quote: randomUUID(),
  delivery: '2090-01-01T14:00',
  buffer: 0,
  notes: '',
};
it('acepta contactos existentes y nuevos sin teléfono y normaliza el nombre', async () => {
  for (const fields of [
    { customer: randomUUID() },
    { customer: 'new', newCustomer: { name: ' Ana ', phone: '' } },
  ]) {
    const order = plainToInstance(OrderDto, { ...input, ...fields });
    expect(
      await validate(order, { whitelist: true, forbidNonWhitelisted: true }),
    ).toHaveLength(0);
    if (order.customer === 'new') expect(order.newCustomer?.name).toBe('Ana');
  }
});
it.each([
  undefined,
  null,
  [],
  { name: ' ', phone: '' },
  { name: 'Ana', phone: '123' },
  { name: 'Ana', phone: '', other: true },
])('rechaza contactos nuevos inválidos %j', async (newCustomer) => {
  const order = plainToInstance(OrderDto, {
    ...input,
    customer: 'new',
    newCustomer,
  });
  expect(
    (await validate(order, { whitelist: true, forbidNonWhitelisted: true }))
      .length,
  ).toBeGreaterThan(0);
});
