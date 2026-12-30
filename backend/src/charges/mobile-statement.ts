import { reportDestinations } from './report-destinations';
import { BadRequestException } from '@nestjs/common';
import { loadGroupCash, rowsOf, type Queryable } from '../capital/group-cash';
import { fromCents, toCents } from '../common/money';
import { buildCashStatement, type CashEntryInput } from './cash-statement';
import { CHARGE_COVERAGE_QUERY } from './report-coverage';

// El lector del estado de cuenta entrega instantes en UTC sin sufijo.
// Ecuador continental usa UTC-5 durante los ciclos admitidos.
export function localEntry(input: CashEntryInput): CashEntryInput {
  const at = new Date(Date.parse(input.at + 'Z') - 5 * 3600000)
    .toISOString()
    .slice(0, 23);
  if (
    ['movement_in', 'movement_out'].includes(input.kind) &&
    input.month !== at.slice(0, 7)
  ) {
    // Los registros manuales históricos conservan el período contable elegido.
    return { ...input, at: input.day + at.slice(10) };
  }
  return { ...input, at, day: at.slice(0, 10), month: at.slice(0, 7) };
}

export function cycleLedger(rows: CashEntryInput[], year: number) {
  const cycle: CashEntryInput[] = [];
  let opening = 0,
    after = 0;
  for (const row of rows) {
    const entry = localEntry(row);
    if (entry.month < year + '-01') opening += toCents(entry.amount);
    else if (entry.month > year + '-12') after += toCents(entry.amount);
    else cycle.push(entry);
  }
  const ledger = buildCashStatement(cycle, year, opening);
  return {
    ...ledger,
    after: fromCents(after),
    physical: fromCents(toCents(ledger.balance) + after),
  };
}

export async function mobileLedger(
  db: Queryable,
  groupId: string,
  year: number,
  readEntries: () => Promise<CashEntryInput[]>,
) {
  const [group] = rowsOf<{
    cycle_year: number;
    modules_config: unknown;
    show_funding: boolean;
  }>(
    await db.query(
      `SELECT cycle_year, modules_config, capital_books AND (
        EXISTS (SELECT 1 FROM loans WHERE group_id = $1) OR
        EXISTS (SELECT 1 FROM extra_activities WHERE group_id = $1)
      ) AS show_funding FROM savings_groups WHERE id = $1`,
      [groupId],
    ),
  );
  if (!group || group.cycle_year !== year)
    throw new BadRequestException('Ciclo no disponible');
  const rows = await readEntries();
  const flows = await db.query(
    `
    SELECT kind || ':' || id AS id, kind, amount, title,
      to_char(instant, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at
    FROM (
      SELECT id, 'investment' AS kind, -investment_cost AS amount, 'Inversión · ' || name AS title, created_at AS instant
      FROM extra_activities WHERE group_id=$1 AND investment_cost <> 0
      UNION ALL SELECT id, 'sale', amount, 'Venta de actividad', sold_at AT TIME ZONE 'UTC'
      FROM extra_activity_sales WHERE group_id=$1 AND reversed_at IS NULL
      UNION ALL SELECT id, 'withdrawal', -amount, 'Retiro de ahorro extra', delivered_at AT TIME ZONE 'UTC'
      FROM extra_savings_withdrawal_deliveries WHERE group_id=$1
    ) f`,
    [groupId],
  );
  for (const row of rowsOf<Omit<CashEntryInput, 'day' | 'month'>>(flows)) {
    rows.push({ ...row, day: row.at.slice(0, 10), month: row.at.slice(0, 7) });
  }
  const ledger = cycleLedger(rows, year);
  return { ledger, group };
}

export async function mobileStatement(
  db: Queryable,
  groupId: string,
  year: number,
  readEntries: () => Promise<CashEntryInput[]>,
) {
  const { ledger, group } = await mobileLedger(db, groupId, year, readEntries);
  const cash = await loadGroupCash(db, groupId);
  const coverage = await db.query(CHARGE_COVERAGE_QUERY, [
    groupId,
    year + '-01',
    year + '-12',
  ]);
  const transfers = await db.query(
    `
    SELECT to_char(date AT TIME ZONE 'UTC' AT TIME ZONE 'America/Guayaquil','YYYY-MM') AS month,
      sum(amount)::text AS amount FROM internal_transfers
    WHERE group_id=$1 GROUP BY 1`,
    [groupId],
  );
  return {
    ...ledger,
    destinations: await reportDestinations(
      db,
      groupId,
      year,
      group.modules_config,
    ),
    books: group.show_funding,
    capital: fromCents(toCents(cash.cash)),
    at: new Date().toISOString(),
    chargeCoverage: coverage.rows,
    transfers: transfers.rows,
  };
}
