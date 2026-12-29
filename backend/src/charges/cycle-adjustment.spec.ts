import { validateSync } from 'class-validator';
import type { DatabaseService } from '../database.service';
import { adjustCycle, CycleAdjustmentDto } from './cycle-adjustment';

const plan: CycleAdjustmentDto = {
  action: 'reschedule',
  periods: ['2027-01'],
  types: ['fee'],
  day: '2027-01-31',
};
function mockDb(protectedCharge = false) {
  const rows = [
    {
      id: 'a',
      due_date: new Date('2027-01-15T20:00Z'),
      protected: protectedCharge,
    },
    { id: 'b', due_date: new Date('2027-01-15T20:00Z'), protected: true },
  ];
  const query = jest.fn((sql: string, params?: unknown[]) => {
    if (sql.includes('FROM savings_groups'))
      return { rows: [{ cycle_year: 2027 }] };
    if (sql.includes('FROM annual_closeouts')) return { rows: [] };
    if (sql.includes('FROM charges')) return { rows };
    if (sql.startsWith('DELETE') || sql.startsWith('UPDATE'))
      return { rowCount: (params?.[0] as string[]).length };
    return { rows: [] };
  });
  const release = jest.fn();
  const db = {
    getClient: () => Promise.resolve({ query, release }),
  } as unknown as DatabaseService;
  return { db, query, release };
}
it('rechaza listas vacías, conceptos de préstamos y meses repetidos', () => {
  for (const patch of [
    { types: [] },
    { types: ['loan_capital'] },
    { periods: ['2027-01', '2027-01'] },
  ]) {
    expect(
      validateSync(Object.assign(new CycleAdjustmentDto(), plan, patch)).length,
    ).toBeGreaterThan(0);
  }
});
it('solo actualiza las filas revisadas al cierre del día de Ecuador', async () => {
  const { db, query, release } = mockDb();
  const preview = await adjustCycle(db, 'g', plan, false);
  expect(preview).toMatchObject({ changed: 1, protected: 1 });
  expect(query).not.toHaveBeenCalledWith(
    expect.stringMatching(/^UPDATE/),
    expect.anything(),
  );
  await adjustCycle(db, 'g', { ...plan, revision: preview.revision }, true);
  expect(query).toHaveBeenCalledWith(expect.stringMatching(/^UPDATE/), [
    ['a'],
    new Date('2027-02-01T04:59:59.999Z'),
  ]);
  expect(release).toHaveBeenCalledTimes(2);
});
it('cancela el borrado si llegó un pago después de revisar', async () => {
  const input: CycleAdjustmentDto = {
    action: 'delete',
    periods: ['2027-01'],
    types: ['fee'],
  };
  const { revision } = await adjustCycle(mockDb().db, 'g', input, false);
  const { db, query } = mockDb(true);
  await expect(
    adjustCycle(db, 'g', { ...input, revision }, true),
  ).rejects.toThrow('cambiaron');
  expect(query).toHaveBeenLastCalledWith('ROLLBACK');
});
it('impide fechas inexistentes o períodos ajenos al ciclo', async () => {
  for (const patch of [
    { day: '2027-02-29' },
    { day: '2028-01-02' },
    { periods: ['2026-12'] },
  ]) {
    await expect(
      adjustCycle(mockDb().db, 'g', { ...plan, ...patch }, false),
    ).rejects.toThrow();
  }
});
