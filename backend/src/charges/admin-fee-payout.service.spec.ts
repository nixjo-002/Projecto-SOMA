import { AdminFeePayoutService } from './admin-fee-payout.service';
import type { DatabaseService } from '../database.service';

describe('revisión de entregas de gestión', () => {
  it('suma los cargos completos y cancela si el saldo cambia antes de bloquear', async () => {
    const userId = '0b6f6a2e-4d1c-4b52-9a39-3c2f1d7e9a11';
    const group = {
      id: 'g',
      cycle_year: 2026,
      modules_config: {
        adminFeePayout: {
          enabled: true,
          recipientUserId: userId,
          since: '2026-02',
        },
      },
    };
    const row = {
      id: 'a',
      period: '2026-02',
      amount: '0.10',
      paid_amount: '0.05',
      fine_amount: null,
    };
    const rows = [row, { ...row, id: 'b', amount: '0.20' }];
    const client = {
      query: jest.fn((sql: string) =>
        Promise.resolve({
          rows: sql.includes('FOR UPDATE OF c')
            ? [{ ...row, paid_amount: '0.10' }, rows[1]]
            : [],
        }),
      ),
      release: jest.fn(),
    };
    const db = {
      query: jest.fn((sql: string) =>
        Promise.resolve({
          rows: sql.includes('FROM savings_groups')
            ? [group]
            : sql.includes('FROM personal_profiles')
              ? [{ user_id: userId, full_name: 'Cuenta' }]
              : sql.includes('SELECT c.id, c.period')
                ? rows
                : [],
        }),
      ),
      getClient: () => Promise.resolve(client),
    };
    const service = new AdminFeePayoutService(db as unknown as DatabaseService);
    const now = new Date('2026-03-01T05:00:00Z');
    const overview = await service.overview(group.id, now);
    expect(overview.pending).toEqual([{ period: '2026-02', total: 0.3 }]);
    await expect(
      service.runGroup(group.id, now, userId, overview.dueRevision),
    ).rejects.toMatchObject({ status: 409 });
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK');
    expect(
      client.query.mock.calls.some(([sql]) => sql.includes('INSERT INTO')),
    ).toBe(false);
    expect(client.release).toHaveBeenCalled();
  });
});
