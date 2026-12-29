import { GroupsService } from './groups.service';

function fixture() {
  const query = jest.fn().mockResolvedValue({ rows: [{ id: 'm' }] });
  const service = new GroupsService(
    { query } as unknown as ConstructorParameters<typeof GroupsService>[0],
    {} as ConstructorParameters<typeof GroupsService>[1],
    {} as ConstructorParameters<typeof GroupsService>[2],
  );
  jest
    .spyOn(service, 'getGroup')
    .mockResolvedValue({ id: 'g', cycle_year: 2027 });
  return { query, service };
}

const movement = {
  period: '2027-01',
  date: '2027-02-01T04:59:59Z',
  type: 'out' as const,
  description: ' Materiales ',
  amount: 1.25,
};

it('valida el día en Ecuador y nunca considera recuperable un ingreso', async () => {
  const { service, query } = fixture();
  await service.addLiquidityMovement('g', { ...movement, recoverable: false });
  await service.addLiquidityMovement('g', movement);
  await service.addLiquidityMovement('g', {
    ...movement,
    type: 'in',
    recoverable: true,
  });
  expect(
    query.mock.calls.map(([, values]: [string, unknown[]]) => values[7]),
  ).toEqual([false, true, false]);
});

it('rechaza otro período, otro ciclo y conceptos vacíos antes de guardar', async () => {
  const { service, query } = fixture();
  for (const changes of [
    { date: '2027-02-01T05:00:00Z' },
    { date: '2026-01-02T17:00:00Z', period: '2026-01' },
    { description: '  ' },
  ]) {
    await expect(
      service.addLiquidityMovement('g', { ...movement, ...changes }),
    ).rejects.toThrow();
  }
  expect(query).not.toHaveBeenCalled();
});
