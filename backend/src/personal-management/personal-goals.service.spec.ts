import type { DatabaseService } from '../database.service';
import { availableMoney, PersonalGoalsService } from './personal-goals.service';

it('mantiene el dinero libre cuando la salida real reemplaza la reserva', () => {
  const before = availableMoney(200, 2525, 5030);
  expect(before).toEqual({ totalSaved: 25.25, reservedDebt: 50.30, free: 124.45, shortfall: 0 });
  expect(availableMoney(149.70, 2525, 0).free).toBe(before.free);
  expect(availableMoney(200, 2525, 0).free).toBe(174.75);
  expect(availableMoney(50, 2525, 5030)).toMatchObject({ free: -25.55, shortfall: 25.55 });
});

describe('convertir una meta en deuda', () => {
  const input = { expectedTarget: 100, expectedSaved: 40, dueOn: '2027-04-15' };
  const prepare = (match: boolean) => {
    const client = {
      release: jest.fn(),
      query: jest.fn((sql: string) => {
        if (sql.includes('FROM personal_profiles')) return { rowCount: 1 };
        if (sql.includes('SELECT name, target_amount FROM personal_goals')) return { rowCount: 1, rows: [{ name: 'Curso', target_amount: '100.00' }] };
        if (sql.includes('SUM(CASE')) return { rows: [{ goal_id: 'goal', saved: '40.00' }] };
        if (sql.includes('SELECT id FROM personal_plans')) return { rowCount: Number(match) };
        if (sql.includes('INSERT INTO personal_plans')) return { rows: [{ id: 'new' }] };
        return { rowCount: 1 };
      }),
    };
    const service = new PersonalGoalsService({ getClient: () => Promise.resolve(client) } as unknown as DatabaseService);
    return { service, queries: () => client.query.mock.calls.map(([sql]) => sql).join('\n') };
  };

  it('archiva la meta y reserva la deuda sin pagar desde el banco', async () => {
    const { service, queries } = prepare(false);
    expect(await service.convertToDebt('owner', 'goal', input, 'actor')).toMatchObject({ planId: 'new' });
    expect(queries()).toContain('INSERT INTO personal_goal_movements');
    expect(queries()).toContain("status = 'archived'");
    expect(queries()).not.toContain('INSERT INTO personal_transactions');
  });

  it('reutiliza el pago elegido sin crear otro', async () => {
    const { service, queries } = prepare(true);
    await service.convertToDebt('owner', 'goal', { ...input, planId: 'same' }, 'actor');
    expect(queries()).not.toContain('INSERT INTO personal_plans');
    expect(queries()).toContain('COMMIT');
  });

  it('si la deuda cambió o pertenece a otro titular la meta sigue intacta', async () => {
    const { service, queries } = prepare(false);
    await expect(service.convertToDebt('owner', 'goal', { ...input, planId: 'other' }, 'actor')).rejects.toThrow('cambió');
    expect(queries()).toContain('ROLLBACK');
    expect(queries()).not.toContain('UPDATE personal_goals');
  });
});
