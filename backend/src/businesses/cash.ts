import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import type { DatabaseService } from '../database.service';
import type { CashDto, LinkExpenseDto } from './dto/cash.dto';
import { lockBusiness } from './lock-business';
import { monthlyInsights } from './insights';

type Entry = CashDto & {
  supply?: number;
  invoice?: string;
  day: string;
  snapshot: unknown;
};
type Ledger = {
  today: string;
  entries: Entry[];
  days: {
    day: string;
    incoming: number;
    outgoing: number;
    movements: Record<string, number>;
  }[];
};
export async function cashBook(db: Pool | PoolClient, id: string) {
  const {
    rows: [book],
  } = await db.query<Ledger>(
    `
 WITH purchases AS (
 SELECT version,coalesce((detail->>'purchased')::date,(created_at AT TIME ZONE 'America/Guayaquil')::date) AS day,
   coalesce(detail->>'paid',detail->>'cents')::bigint AS cents,
   detail->>'name' AS name,detail->>'supplier' AS supplier,detail->>'invoice' AS invoice
 FROM business_stock_events WHERE business_id=$1 AND kind='purchase'
 ), flows AS (
 SELECT (created_at AT TIME ZONE 'America/Guayaquil')::date AS day,cents,
   CASE WHEN cents > 0 THEN 'collection' ELSE 'refund' END AS source
 FROM business_collections WHERE business_id=$1
 UNION ALL SELECT day,-cents,'purchase' FROM purchases
 UNION ALL SELECT day,CASE WHEN kind='deposit' THEN cents ELSE -cents END,kind
 FROM business_cash WHERE business_id=$1 AND kind NOT IN ('bill','close')
 ), grouped AS (
   SELECT day, source, sum(cents) AS amount FROM flows WHERE cents<>0 GROUP BY day,source
 ), daily AS (
   SELECT day,sum(greatest(amount,0)) AS incoming,sum(greatest(-amount,0)) AS outgoing,
          json_object_agg(source,amount) AS movements FROM grouped GROUP BY day
 )
 SELECT to_char(clock_timestamp() AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS today,
 coalesce((SELECT json_agg(d ORDER BY d.day) FROM daily d),'[]') AS days,
 coalesce((SELECT json_agg(p ORDER BY day DESC,version DESC) FROM purchases p WHERE cents>0),'[]') AS "paidPurchases",
 coalesce((SELECT json_agg(e ORDER BY e.sequence) FROM (SELECT b.sequence,b.kind,b.label,b.day,b.cents,b.due,b.bill,b.snapshot,b.supply,coalesce(b.extra_quote,l.quote) AS "extraQuote",inv.number AS invoice,coalesce(inv.supplier,o.supplier) AS supplier,coalesce(inv.number,o.name) AS item
 FROM business_cash b LEFT JOIN business_extra_links l USING(business_id,sequence) LEFT JOIN business_invoices inv ON inv.business_id=b.business_id AND inv.bill=b.sequence LEFT JOIN business_supply_orders s ON s.business_id=b.business_id AND s.number=b.supply
 LEFT JOIN business_offers o ON o.business_id=s.business_id AND o.id=s.offer WHERE b.business_id=$1) e),'[]') AS entries
 `,
    [id],
  );
  const balance = book.days.reduce((s, d) => s + d.incoming - d.outgoing, 0);
  const owed = new Map<number, number>();
  for (const e of book.entries) {
    if (e.kind === 'bill') owed.set(e.sequence, e.cents);
    if (e.bill) owed.set(e.bill, (owed.get(e.bill) ?? 0) - e.cents);
  }
  const bills = book.entries
    .filter((e) => e.kind === 'bill' && owed.get(e.sequence))
    .map((e) => ({ ...e, remaining: owed.get(e.sequence)! }));
  return { ...book, balance, bills };
}
// Solo se clasifica un gasto elegido. Nunca se cambia el asiento original.
export function linkExpense(
  db: DatabaseService,
  owner: string,
  dto: LinkExpenseDto,
) {
  return lockBusiness(db, owner, (client, id) =>
    linkExpenseLocked(client, id, dto),
  );
}
export async function linkExpenseLocked(
  client: PoolClient,
  id: string,
  dto: LinkExpenseDto,
) {
  const { sequence, cents } = dto;
  const quote = dto.quote.toLowerCase();
  const book = await cashBook(client, id);
  const entry = book.entries.find((e) => e.sequence === sequence);
  if (!entry || entry.kind !== 'expense' || entry.cents !== cents)
    throw new ConflictException('Revisa el gasto original.');
  if (entry.extraQuote === quote) return { sequence };
  if (
    entry.extraQuote ||
    book.entries.some(
      (e) => e.kind === 'close' && e.label >= entry.day.slice(0, 7),
    )
  )
    throw new ConflictException(
      'El gasto ya está vinculado o pertenece a un mes cerrado.',
    );
  const linked = book.entries
    .filter((e) => e.extraQuote === quote)
    .reduce((sum, e) => sum + e.cents, 0);
  const result = await client.query(
    `SELECT 1 FROM business_orders WHERE business_id=$1 AND quote=$2
       AND status IN ('ready','delivered','cancelled')
       AND (production#>>'{result,extraCost}')::bigint >= $3 FOR UPDATE`,
    [id, quote, linked + cents],
  );
  if (!result.rowCount)
    throw new ConflictException(
      'El gasto supera el adicional pendiente o falta terminar la preparación.',
    );
  await client.query(
    'INSERT INTO business_extra_links(business_id,sequence,quote) VALUES ($1,$2,$3)',
    [id, sequence, quote],
  );
  return { sequence };
}
export function recordCash(db: DatabaseService, owner: string, dto: CashDto) {
  return lockBusiness(db, owner, async (client, id) => {
    const book = await cashBook(client, id);
    const { sequence, kind, cents, bill, due } = dto;
    const label = dto.label.trim();
    const extraQuote = dto.extraQuote?.toLowerCase();
    const existing = book.entries[sequence - 1];
    if (
      existing &&
      existing.kind === kind &&
      existing.label === label &&
      existing.cents === cents &&
      (existing.extraQuote ?? undefined) === extraQuote &&
      (existing.bill ?? undefined) === bill &&
      (existing.due ?? undefined) === due
    )
      return { sequence };
    if (sequence !== book.entries.length + 1)
      throw new ConflictException(
        'La caja cambió. Actualiza antes de continuar.',
      );
    if (
      !label ||
      (kind === 'close') !== (cents === 0) ||
      (kind === 'bill') !== (due !== undefined) ||
      (kind === 'payment') !== (bill !== undefined)
    )
      throw new BadRequestException('Revisa el movimiento.');
    if (
      due &&
      (!Number.isFinite(Date.parse(due)) ||
        new Date(due).toISOString().slice(0, 10) !== due)
    )
      throw new BadRequestException('Fecha inválida.');
    if (extraQuote !== undefined) {
      if (kind !== 'expense')
        throw new BadRequestException('Elige un pago de adicional.');
      const applied = book.entries.filter((e) => e.extraQuote === extraQuote);
      const linked = applied.reduce((sum, e) => sum + e.cents, 0);
      const {
        rows: [order],
      } = await client.query<{ cost: string | null }>(
        `SELECT o.production#>>'{result,extraCost}' AS cost FROM business_orders o
         JOIN business_quotes q ON q.business_id=o.business_id AND q.id=o.quote
         WHERE o.business_id=$1 AND o.quote=$2 AND q.snapshot ? 'extra'
         AND o.status IN ('ready','delivered','cancelled') FOR UPDATE OF o`,
        [id, extraQuote],
      );
      if (linked && linked >= Number(order?.cost))
        throw new ConflictException(
          'Ya registraste el pago de este adicional.',
        );
      if (!order?.cost || Number(order.cost) !== cents + linked)
        throw new ConflictException(
          'Revisa el pedido terminado y el importe real de su adicional.',
        );
    }
    if (bill) {
      const debt = book.bills.find((e) => e.sequence === bill);
      if (!debt || debt.remaining < cents || label !== debt.label)
        throw new ConflictException(
          'Revisa el saldo y el proveedor de la cuenta.',
        );
    }
    if (kind === 'withdrawal' && cents > book.balance)
      throw new ConflictException('El retiro supera el saldo registrado.');
    let snapshot = null;
    if (kind === 'close') {
      if (
        !/^20\d{2}-(0[1-9]|1[0-2])$/.test(label) ||
        label >= book.today.slice(0, 7) ||
        book.entries.some((e) => e.kind === 'close' && e.label === label)
      )
        throw new ConflictException('Elige un mes terminado y sin cerrar.');
      const r = await monthlyInsights(client, id, label);
      const expenses = book.entries
        .filter(
          (e) =>
            e.day.startsWith(label) &&
            ((e.kind === 'expense' && !e.extraQuote) ||
              (e.kind === 'bill' && !e.supply && !e.invoice)),
        )
        .reduce((s, e) => s + e.cents, 0);
      const days = book.days.filter((d) => d.day.startsWith(label));
      const opening = book.days
        .filter((d) => d.day.slice(0, 7) < label)
        .reduce((s, d) => s + d.incoming - d.outgoing, 0);
      const incoming = days.reduce((s, d) => s + d.incoming, 0),
        outgoing = days.reduce((s, d) => s + d.outgoing, 0);
      snapshot = {
        opening,
        incoming,
        outgoing,
        closing: opening + incoming - outgoing,
        expenses,
        measured: r.measured,
        missing: r.missing,
        commercial: r.commercial,
        profit: r.profit - r.losses - r.cancelledCost - r.commercial - expenses,
      };
    }
    await client.query(
      'INSERT INTO business_cash(business_id,sequence,kind,label,cents,due,bill,snapshot,day,extra_quote) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [
        id,
        sequence,
        kind,
        label,
        cents,
        due,
        bill,
        snapshot,
        book.today,
        extraQuote,
      ],
    );
    return { sequence };
  });
}
