import { ForbiddenException } from '@nestjs/common';
import { GroupResultsService } from './group-results.service';
import { readResults } from './group-results';
import { loadGroupCash } from './group-cash';
import type { DatabaseService } from '../database.service';
import type { TimeService } from '../time/time.service';

jest.mock('./group-results', () => ({ readResults: jest.fn() }));
jest.mock('./group-cash', () => ({
  rowsOf: (r: { rows: unknown[] }) => r.rows,
  loadGroupCash: jest.fn(),
}));
jest.mock('./admin-fee-advances', () => ({
  adminFeePayoutsOut: () => ({ allTime: 0 }),
}));

function setup(member = true) {
  const db = {
    query: jest.fn((sql: string) => {
      if (sql.includes('SELECT cycle_year'))
        return {
          rows: member ? [{ cycle_year: 2026, capital_books: false }] : [],
        };
      if (sql.includes('AS allocated') || sql.includes('::text allocated'))
        return { rows: [{ allocated: '200', management: '10' }] };
      return { rows: [] };
    }),
    release: jest.fn(),
  };
  jest.mocked(readResults).mockResolvedValue({
    capitalDifference: 0.02,
    sources: { vouchers: 200 },
  } as Awaited<ReturnType<typeof readResults>>);
  jest.mocked(loadGroupCash).mockResolvedValue({
    cash: -10,
    totalCollected: 190,
    adminFeeAdvances: 0,
  } as Awaited<ReturnType<typeof loadGroupCash>>);
  const service = new GroupResultsService(
    { getClient: () => Promise.resolve(db) } as unknown as DatabaseService,
    { now: () => new Date() } as TimeService,
  );
  return { service, db };
}
beforeEach(() => jest.clearAllMocks());
it('niega el grupo antes de consultar movimientos y libera la conexión', async () => {
  const { service, db } = setup(false);
  await expect(service.summary('group', 'other')).rejects.toThrow(
    ForbiddenException,
  );
  expect(readResults).not.toHaveBeenCalled();
  expect(db.query).toHaveBeenCalledWith('ROLLBACK');
  expect(db.release).toHaveBeenCalled();
});
it('omite conciliación y caja de la respuesta al socio', async () => {
  const { service } = setup();
  const result = await service.summary('group', 'member');
  expect(JSON.parse(JSON.stringify(result))).toEqual({
    books: false,
    sources: { vouchers: 200 },
    asOf: result.asOf,
  });
  expect(loadGroupCash).not.toHaveBeenCalled();
});
it('distingue gestión cobrada, caja física y base de capital', async () => {
  const { service } = setup();
  expect((await service.summary('group', null)).audit).toMatchObject({
    physical: 0,
    management: 10,
    unallocated: 0,
    capitalDifference: 0.02,
    cash: { cash: -10 },
  });
});
