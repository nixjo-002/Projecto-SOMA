import { buildAccountStatement } from './account-statement';
import { fundEntries, personalFunds } from './fund-custody';
import type { CashEntryInput } from '../charges/cash-statement';

const initialOwner = process.env.SOMA_FUND_OWNER_USER_ID;
beforeEach(() => { process.env.SOMA_FUND_OWNER_USER_ID = 'owner'; });
afterEach(() => {
  if (initialOwner === undefined) delete process.env.SOMA_FUND_OWNER_USER_ID;
  else process.env.SOMA_FUND_OWNER_USER_ID = initialOwner;
});

it('una caja ajena conserva sus pagos y descuenta multas sin consultar la custodia', async () => {
  const db = { query: jest.fn() };
  for (const user of ['another', 'owner']) {
    if (user === 'owner') delete process.env.SOMA_FUND_OWNER_USER_ID;
    const result = await personalFunds(db, user, [group]);
    expect(result.total).toBe(0);
    expect(result.movements).toEqual([]);
    expect(balance(result)).toBe(10);
    expect(fundEntries(result.funds[0], entries)[1]).toMatchObject({ kind: 'movement_out', amount: -2.35 });
  }
  expect(db.query).not.toHaveBeenCalled();
});

const group = { id: 'g', name: 'Ahorro' };
const day = '2026-03-09';
const movement = { id: 'v:allocation', ref_id: 'voucher', day, at: day, amount: '2.35', via: 'payment' };
const cash = (id: string, kind: CashEntryInput['kind'], amount: number): CashEntryInput =>
  ({ id, kind, amount, month: '2026-03', day, at: day, title: id });
const entries = [cash('v:voucher', 'payment', 12.35), cash('sf:v:voucher', 'soma_fines', -2.35),
  cash('admin', 'admin_fee_payout', -1)];

function read(active: boolean, mine?: boolean, reversed = false) {
  const db = { query: (sql: string) => {
    if (sql.includes('personal_fund_parts')) return Promise.resolve({ rows: [] });
    if (sql.includes('personal_soma_custody')) return Promise.resolve({ rows: mine == null ? [] : [{ ...group, mine, movement_id: movement.id }] });
    if (sql.includes('SELECT modules_config')) return Promise.resolve({ rows: [{ modules_config: { finesToSomaFund: { enabled: true } } }] });
    if (sql.includes('voucher_allocations')) return Promise.resolve({ rows: reversed ? [] : [movement] });
    throw new Error(sql);
  } };
  return personalFunds(db, 'owner', active ? [group] : []);
}

function balance(result: Awaited<ReturnType<typeof read>>) {
  return buildAccountStatement({
    month: '2026-03', openingBalance: 0,
    personal: [{ id: 'admin-income', day, amount: 1 }],
    groups: result.funds.map(f => ({ ...group, entries: fundEntries(f, f.active ? entries : []) })),
  }).month_end;
}

it('conserva fondo y gestión al quitar la última caja y no los duplica al volver', async () => {
  const linked = await read(true);
  const detached = await read(false, true);
  const relinked = await read(true, true);
  for (const result of [linked, detached, relinked]) {
    expect(result.total).toBe(2.35);
    expect(result.movements).toHaveLength(1);
  }
  expect(balance(linked)).toBe(12.35);
  expect(balance(detached)).toBe(3.35);
  expect(balance(relinked)).toBe(12.35);
});

it('no atribuye a otra cuenta los fondos ya recibidos', async () => {
  const changed = await read(true, false);
  expect(changed.total).toBe(0);
  expect(changed.movements).toEqual([]);
  expect(balance(changed)).toBe(10);
});

it('una multa anulada desaparece sin alterar el pago de gestión', async () => {
  const reversed = await read(false, true, true);
  expect(reversed.total).toBe(0);
  expect(balance(reversed)).toBe(1);
});
