import { it, expect, vi } from 'vitest';
import { mobileActivities } from './mobileActivities';

const group = {
  id: 'g',
  cycle_year: 2027,
  modules_config: { extraActivity: { enabled: true } },
  members: [
    { id: 'm', last_name: 'Vera', first_name: 'Ana', status: 'active' },
    { id: 's', status: 'suspended' },
  ],
};
const input = {
  name: 'Rifa',
  unitLabel: 'boletos',
  termMonths: 1,
  paymentDeadlineDay: 31,
  investmentCost: 0,
  assignments: [{ memberId: 'm', quantity: 2, pricePerUnit: 0.15 }],
};
const clock = { systemTime: '2027-02-01T03:00:00Z' };
const activity = {
  id: 'a',
  name: 'Rifa',
  unit_label: 'boletos',
  status: 'active',
  term_months: 1,
  payment_deadline_day: 31,
  investment_cost: '0',
  assignments: input.assignments,
};
function mock(...responses: unknown[]) {
  const f = vi.fn<(path: string, opts?: RequestInit) => Promise<unknown>>();
  for (const r of responses) f.mockResolvedValueOnce(r);
  return f;
}
it('respeta el día de Ecuador y el último día de febrero, sin escribir en la vista previa', async () => {
  const first = mock([], clock);
  const preview = await mobileActivities(group, 'preview', input, first);
  expect(first).toHaveBeenCalledTimes(2);
  expect(preview.data).toMatchObject({ due: '2027-02-28', amounts: [30], total: 30 });
  const revision = (preview.data as { revision: string }).revision;
  const create = mock([], clock, { success: true });
  expect(
    (
      await mobileActivities(
        group,
        'create',
        { ...input, revision, groupId: 'other', simulatedDate: '2030' },
        create,
      )
    ).status,
  ).toBe(200);
  expect(JSON.parse(String(create.mock.calls[2][1]?.body))).toEqual({
    ...input,
    groupId: 'g',
    simulatedDate: clock.systemTime,
  });
  const retry = mock([activity], clock);
  expect((await mobileActivities(group, 'create', { ...input, revision }, retry)).status).toBe(409);
  expect(retry).toHaveBeenCalledTimes(2);
});
it('impide cargos fuera de ciclo, duplicados, sin valor o a socios suspendidos', async () => {
  for (const patch of [
    { termMonths: 12 },
    { assignments: [...input.assignments, ...input.assignments] },
    ...[{ quantity: 0 }, { pricePerUnit: -1 }, { memberId: 's' }, { memberId: 'other' }].map((a) => ({
      assignments: [{ ...input.assignments[0], ...a }],
    })),
  ]) {
    expect((await mobileActivities(group, 'preview', { ...input, ...patch }, mock([], clock))).status).toBe(400);
  }
  for (const systemTime of ['2026-12-28', '2027-12-28'])
    expect((await mobileActivities(group, 'preview', input, mock([], { systemTime }))).status).toBe(400);
  expect((await mobileActivities({ ...group, modules_config: {} }, 'list', {}, mock())).status).toBe(403);
});
it('valida el capital y la procedencia de la inversión', async () => {
  const form = { ...input, investmentCost: 2 };
  expect(
    (await mobileActivities(group, 'preview', form, mock([], clock, { global: { physicalCash: 1 } }))).status,
  ).toBe(400);
  const funded = { ...group, capital_books: true };
  const preview = await mobileActivities(
    funded,
    'preview',
    form,
    mock([], clock, { cash: 3 }, { enabled: true, rows: [{ amount: 2, name: 'A', bucketLabel: 'Ahorro' }] }),
  );
  expect(preview.data).toMatchObject({ available: 3, funding: [{ amount: 2, bucket: 'Ahorro' }] });
});
it('mantiene abonos y cargos históricos sin asociación y protege la edición', async () => {
  const charge = {
    type: 'extra_activity',
    user_id: 'm',
    due_date: '2027-02-28T15:00:00Z',
    period: '2027-02:ea_test',
    amount: 5,
    paid_amount: 2,
    status: 'partial',
  };
  const result = await mobileActivities(
    group,
    'list',
    {},
    mock([activity], clock, [
      { ...charge, id: 'c', activity_id: 'a' },
      { ...charge, id: 'd' },
    ]),
  );
  expect(result.data).toMatchObject({
    months: 11,
    lines: [{ name: 'Vera - Ana', activity: 'a', paid: 200, pending: 300 }, { activity: null }],
  });
  const { revision } = (result.data as { activities: { revision: string }[] }).activities[0];
  const rename = mock([activity], { success: true });
  await mobileActivities(
    group,
    'rename',
    { ...input, id: 'a', revision, investmentCost: 100, assignments: [] },
    rename,
  );
  expect(JSON.parse(String(rename.mock.calls[1][1]?.body))).toMatchObject(input);
  expect((await mobileActivities(group, 'archive', { id: 'foreign', revision }, mock([activity]))).status).toBe(
    409,
  );
  const archive = mock([activity], { success: true });
  await mobileActivities(group, 'archive', { id: 'a', revision }, archive);
  expect(archive).toHaveBeenLastCalledWith('/extra-activities/a', { method: 'DELETE' });
});
