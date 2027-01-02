import { Queryable, rowsOf } from '../capital/group-cash';
import { listSomaFineMovements, SOMA_FINES_ROWS_SQL, SomaFineMovement } from '../capital/soma-fines';
import { fromCents, toCents } from '../common/money';
import type { CashEntryInput } from '../charges/cash-statement';

// Una sola sentencia. Si falla la custodia tampoco se elimina el vínculo.
// Solo se fija el destinatario. El importe y las anulaciones siguen en el libro original.
export const UNLINK_GROUP_SQL = `
  WITH removed AS (
    DELETE FROM personal_group_links WHERE group_id = $1 AND user_id = $2 RETURNING *
  ), retained AS (
    INSERT INTO personal_soma_custody (group_id, movement_id, user_id)
    SELECT r.group_id, f.id, r.user_id FROM removed r
    JOIN savings_groups g ON g.id = r.group_id
    CROSS JOIN (${SOMA_FINES_ROWS_SQL}) f
    WHERE g.modules_config #> '{finesToSomaFund,enabled}' = 'true'::jsonb
    ON CONFLICT (group_id, movement_id) DO NOTHING
  )
  SELECT group_id FROM removed`;

type Group = { id: string; name: string };
type Withdrawal = Group & { transaction_id: string; amount: string; day: string; at: string };
type Custody = Group & { movement_id: string; mine: boolean };

// El permiso depende del titular del perfil, nunca del operador que abre el panel.
export function ownsSomaFund(userId: string) {
  const owner = process.env.SOMA_FUND_OWNER_USER_ID?.trim().toLowerCase();
  return !!owner && owner === userId.toLowerCase();
}

export async function personalFunds(db: Queryable, userId: string, linked: Group[]) {
  if (!ownsSomaFund(userId)) {
    // La caja sigue en el estado de cuenta, pero sus multas salen del banco del titular.
    const funds = linked.map(group => ({
      ...group, active: true, externalOnly: true, amount: 0,
      movements: [] as SomaFineMovement[], external: new Map<string, number>(),
    }));
    return { funds, movements: [], total: 0 };
  }
  const held = rowsOf<Custody>(await db.query(`
    SELECT g.id, g.name, c.movement_id, c.user_id = $1 AS mine
    FROM personal_soma_custody c JOIN savings_groups g ON g.id = c.group_id
    WHERE c.user_id = $1 OR c.group_id = ANY($2::uuid[])`, [userId, linked.map(g => g.id)]));
  const sources = new Map(linked.map(g => [g.id, g]));
  const withdrawals = rowsOf<Withdrawal>(await db.query(`
    SELECT g.id, g.name, t.id AS transaction_id, part.amount, to_char(t.occurred_on, 'YYYY-MM-DD') AS day,
           to_char(t.created_at AT TIME ZONE 'America/Guayaquil', 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at
    FROM personal_transactions t JOIN personal_fund_parts part ON part.transaction_id = t.id
    JOIN savings_groups g ON g.id = part.group_id
    WHERE t.user_id = $1 AND t.voided_at IS NULL`, [userId]));
  for (const row of withdrawals) sources.set(row.id, { id: row.id, name: row.name });
  const owners = new Map<string, boolean>();
  for (const row of held) {
    owners.set(row.id + ':' + row.movement_id, row.mine);
    if (row.mine) sources.set(row.id, { id: row.id, name: row.name });
  }
  const funds = await Promise.all([...sources.values()].map(async group => {
    const active = linked.some(g => g.id === group.id);
    const rows = await listSomaFineMovements(db, group.id);
    const mine = (m: SomaFineMovement) => owners.get(group.id + ':' + m.id) ?? active;
    const movements = rows.filter(mine).map(m => ({ ...m, groupId: group.id, groupName: group.name }));
    const outgoing = withdrawals.filter(w => w.id === group.id).map(w => ({
      id: 'bank:' + w.transaction_id + ':' + w.id, refId: w.transaction_id, amount: -Number(w.amount),
      at: w.at, day: w.day, memberName: null, via: 'bank' as const, chargeType: 'fund_income',
      groupId: group.id, groupName: group.name,
    }));
    const external = new Map<string, number>();
    if (active) for (const m of rows) {
      if (mine(m)) continue;
      const key = (m.via === 'payment' ? 'sf:v:' : 'sf:a:') + m.refId;
      external.set(key, (external.get(key) ?? 0) + toCents(m.amount));
    }
    const all = [...movements, ...outgoing];
    return { id: group.id, name: group.name, active, movements: all, external,
      amount: fromCents(all.reduce((sum, m) => sum + toCents(m.amount), 0)) };
  }));
  let balance = 0;
  const movements = funds.flatMap(f => f.movements)
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
    .map(m => ({ ...m, balanceAfter: fromCents(balance += toCents(m.amount)) }));
  return { funds, movements, total: fromCents(balance) };
}

// Sin la caja, solo queda el abono al fondo en su fecha original. Con la caja,
// únicamente las multas que recibió otra cuenta son una salida real del banco.
export function fundEntries(fund: Awaited<ReturnType<typeof personalFunds>>['funds'][number], entries: CashEntryInput[]): CashEntryInput[] {
  if ('externalOnly' in fund) return entries.map(entry => entry.kind === 'soma_fines' ? {
    ...entry, kind: 'movement_out', title: 'Salida por multas del grupo', detail: null, parentId: undefined,
  } : entry);
  if (!fund.active) return fund.movements.map(m => ({
    id: 'fund:' + m.id, day: m.day, at: m.at, month: m.day.slice(0, 7),
    kind: m.via === 'bank' ? 'movement_out' : 'movement_in', amount: m.amount,
    title: m.via === 'bank' ? 'De Fondos de SOMA al banco' : 'Abono a Fondos de SOMA',
  }));
  entries = entries.concat(fund.movements.filter(m => m.via === 'bank').map(m => ({
    id: 'fund:' + m.id, day: m.day, at: m.at, month: m.day.slice(0, 7),
    kind: 'movement_out' as const, amount: m.amount, title: 'De Fondos de SOMA al banco',
  })));
  if (!fund.external.size) return entries;
  return entries.flatMap(entry => {
    const outside = fund.external.get(entry.id);
    if (!outside || entry.kind !== 'soma_fines') return [entry];
    const internal = toCents(entry.amount) + outside;
    const out: CashEntryInput = { ...entry, id: 'out:' + entry.id, kind: 'movement_out',
      parentId: undefined, amount: -fromCents(outside), title: 'Fondos de SOMA en otra cuenta', detail: null };
    return internal ? [{ ...entry, amount: fromCents(internal) }, out] : [out];
  });
}
