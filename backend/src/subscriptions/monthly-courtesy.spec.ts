import type { Pool } from 'pg';
import { renewCourtesies } from './monthly-courtesy';

function fixture(owner: boolean) {
  const due = { target: 'user', service: 'personal', id: '17' };
  const client = {
    query: jest.fn((sql: string) => Promise.resolve({
      rowCount: sql.includes('SKIP LOCKED') ? Number(owner) : 1,
    })),
    release: jest.fn(),
  };
  const pool = {
    query: () => Promise.resolve({ rows: [due] }),
    connect: () => Promise.resolve(client),
  } as unknown as Pool;
  return { pool, client };
}

it('deja la cortesía para el siguiente ciclo de revisión si hay un cambio concurrente', async () => {
  const { pool, client } = fixture(false);
  expect(await renewCourtesies(pool)).toBe(0);
  expect(client.query.mock.calls.some(([q]) => q.includes('INSERT'))).toBe(
    false,
  );
  expect(client.release).toHaveBeenCalledTimes(1);
});

it('revierte un fallo de escritura antes de liberar la conexión', async () => {
  const { pool, client } = fixture(true);
  client.query
    .mockResolvedValueOnce({ rowCount: 0 })
    .mockResolvedValueOnce({ rowCount: 1 })
    .mockRejectedValueOnce(new Error('insert'));
  await expect(renewCourtesies(pool)).rejects.toThrow('insert');
  expect(client.query).toHaveBeenLastCalledWith('ROLLBACK');
  expect(client.release).toHaveBeenCalledTimes(1);
});
