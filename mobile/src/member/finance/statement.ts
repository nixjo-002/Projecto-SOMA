import type { FlowFields, MovementItem, MyFinance, OverviewView, SomaFundView, StatementRow } from "./types";

export type MoveFilter = { filter: "all" | "income" | "expense" | "groups"; category: string | null };
export const ALL_MOVES: MoveFilter = { filter: "all", category: null };

type MonthlyEntry = {
  month: string; total: number; first: boolean; last: boolean;
} & (
  | { kind: "interest"; item: NonNullable<OverviewView["interest"]>["months"][number]["days"][number] }
  | { kind: "fund"; item: SomaFundView["months"][number]["rows"][number] }
);

export type Entry = MonthlyEntry | StatementEntry;
export type StatementEntry = {
  kind: "statement";
  day: string;
  closing: number | null;
  first: boolean;
  last: boolean;
  account?: "bank" | "cash";
  item: StatementRow | MovementItem;
};

function passes(row: FlowFields, moves: MoveFilter) {
  if (moves.filter === "all") return true;
  if (moves.filter === "groups") return false;
  return row.flow === moves.filter && (!moves.category || row.categoryKey === moves.category);
}

// Una fila por operación, incluso cuando todo el mes se registró en un solo día.
// El cierre siempre es el del servidor, independientemente del filtro.
export function statement(data: MyFinance, account: "bank" | "cash", requested: MoveFilter) {
  const { filter, category } = requested;
  const flow = filter === "income" || filter === "expense";
  const breakdown = flow ? data.flows_view?.[filter] : null;
  const moves = category && !breakdown?.categories.some(c => c.key === category)
    ? { filter, category: null } : requested;
  const combined = flow && data.cash_view ? data.flows_view?.days : undefined;
  const cash = account === "cash" ? data.cash_view : null;
  const view = !cash ? data.account_view : null;
  const days = combined ?? view?.days ?? cash?.statement.days ?? data.statement_view?.days ?? [];
  const rows: StatementEntry[] = [];
  for (const day of days) {
    const start = rows.length;
    for (const item of "items" in day ? day.items : day.rows) {
      if ("type" in item && item.type !== "personal") {
        if (filter !== "all" && !(filter === "groups" && item.type === "group")) continue;
      } else if (!cash || combined) {
        if (!passes(item, moves)) continue;
      }
      rows.push({
        kind: "statement", day: day.day, closing: "closing" in day ? day.closing : null,
        first: start === rows.length, last: false, item,
        account: combined ? undefined : cash ? "cash" : "bank",
      });
    }
    if (rows.length > start) rows[rows.length - 1].last = true;
  }
  return { rows, moves, breakdown, cash, view, filtered: !!combined || !!days.length };
}

type FundRow = SomaFundView["months"][number]["rows"][number];

// El servidor envía una salida por grupo. En orden descendente la primera tiene el saldo final.
function groupWithdrawals(rows: FundRow[]) {
  const result: FundRow[] = [];
  const withdrawals = new Map<string, FundRow>();
  for (const row of rows) {
    if (!row.id.startsWith("bank:")) {
      result.push(row);
      continue;
    }
    const id = row.id.split(":").slice(0, 2).join(":");
    const previous = withdrawals.get(id);
    if (!previous) {
      const item = { ...row, id };
      withdrawals.set(id, item);
      result.push(item);
    } else {
      previous.parts ??= [{ group: previous.group, amount: previous.amount }];
      previous.parts.push({ group: row.group, amount: row.amount });
      previous.amount = (Math.round(previous.amount * 100) + Math.round(row.amount * 100)) / 100;
    }
  }
  return result;
}

export function monthlyRows(data: MyFinance, tab: string, withdrawalsOnly = false): MonthlyEntry[] {
  if (tab === "interest") {
    return data.overview_view?.interest?.months.flatMap(({ month, total, days }) =>
      days.map((item, i): MonthlyEntry => ({ kind: "interest", month, total, item, first: i === 0, last: i === days.length - 1 }))
    ) ?? [];
  }
  if (tab === "somaFund" && data.profile.can_view_soma_fund && data.soma_fund_view?.months.length) {
    return data.soma_fund_view.months.flatMap(({ month, total, rows }) => {
      // Las salidas al banco se identifican por la clave de fund-custody, incluso en copias guardadas.
      const visible = groupWithdrawals(withdrawalsOnly ? rows.filter(row => row.id.startsWith("bank:")) : rows);
      const subtotal = withdrawalsOnly
        ? visible.reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100
        : total;
      return visible.map((item, i): MonthlyEntry => ({ kind: "fund", month, total: subtotal, item, first: i === 0, last: i === visible.length - 1 }));
    });
  }
  return [];
}

export function rowKey(row: Entry) {
  if (row.kind === "interest") return "interest/" + row.item.on;
  if (row.kind === "fund") return "fund/" + row.item.id;
  return row.day + "/" + ("type" in row.item ? row.item.type : row.account ?? "flow") + "/" + row.item.id;
}

// La confirmación de una anulación necesita identificar la fecha original.
export function manualEntries(transactions: MyFinance["transactions"] = []) {
  return new Map(transactions.filter(t => t.can_void && t.occurred_on).map(t => [t.id, t]));
}

// Solo se comparan las filas montadas. El cierre del día se dibuja en la primera.
function sameFields(a: object, b: object, skip?: string) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key =>
    Object.hasOwn(b, key) && (key === skip || Object.is(Reflect.get(a, key), Reflect.get(b, key))));
}

export function sameEntry(a: Entry, b: Entry) {
  if (a === b) return true;
  if (a.kind !== "statement" || b.kind !== "statement") return false;
  if (a.day !== b.day || a.account !== b.account || a.first !== b.first || a.last !== b.last ||
      (a.first && a.closing !== b.closing)) return false;
  const x = a.item, y = b.item;
  if (x === y) return true;
  if ("type" in x && x.type === "group") {
    return "type" in y && y.type === "group" && sameFields(x, y, "fines") &&
      x.fines.length === y.fines.length && x.fines.every((fine, i) => sameFields(fine, y.fines[i]));
  }
  return sameFields(x, y);
}
