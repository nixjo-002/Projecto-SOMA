import { normalized } from "./cycle";
export const keys = ["fee", "agasajo", "extra"] as const;
export type Bucket = (typeof keys)[number];
export const names = { fee: "Cuotas", agasajo: "Agasajo", extra: "Ahorro extra", soma: "Fondo SOMA" };
export type Balance = {
  free: number;
  lent: number;
  earned: number;
  contributed: number;
  funded: number;
  capitalReturned: number;
};
export type Person = {
  userId: string;
  name: string;
  status: string | null;
  openWithdrawal: boolean;
  buckets: Record<Bucket, Balance>;
};
export type Venture = {
  id: string;
  kind: "activity" | "loan";
  title: string;
  date: string | null;
  principal: number;
  capitalReturned: number;
  earned: number;
  archived?: boolean;
  byBucket: Record<Bucket | "soma", number>;
};
export type Withdrawal = {
  id: string;
  name: string;
  requested_amount: number;
  approved_amount: number | null;
  remaining: number | null;
  delivered: number;
  freeNow: number;
  reason: string | null;
  decision_note: string | null;
  status: "pending" | "approved" | "cancelled" | "rejected" | "delivered";
  nextCutDate: string;
  created_at: string;
  deliveries: { id: string; amount: number; method: string; reference: string | null; delivered_at: string }[];
};
export type Sale = {
  id: string;
  amount: number;
  buyer_note: string | null;
  sold_at: string;
  reversed_at: string | null;
  reversed_reason: string | null;
};
export type Settings = {
  enabled: boolean;
  depositsPaused: boolean;
  minDeposit: number;
  lastDepositMonth: number;
  targetExtraPercent: number;
  targetAgasajoPercent: number;
};
export type Capital = {
  books: {
    enabled: boolean;
    cycleYear: number;
    cycleClosed: boolean;
    cash: number;
    somaFund: Pick<Balance, "free" | "lent" | "earned">;
    totals: Record<Bucket, Balance>;
    members: Person[];
    ventures: Venture[];
    warnings: { name: string; bucket: Bucket; free: number; userId: string }[];
  };
  settings: Settings;
  today: string;
  withdrawals: Withdrawal[];
  deposits: {
    voucher_id: string;
    amount: number;
    date: string;
    name: string;
    bank_name: string | null;
    transaction_id: string | null;
  }[];
};
export const statuses = {
  pending: "Por aprobar",
  approved: "Por entregar",
  cancelled: "Cerrado",
  rejected: "Rechazado",
  delivered: "Entregado",
};
export function available(w: Pick<Withdrawal, "remaining" | "freeNow">) {
  return Math.max(0, Math.min(w.remaining ?? 0, w.freeNow));
}
export function total(b: Person["buckets"], field: "lent" | "free" | "earned") {
  return keys.reduce((s, k) => s + Math.round(b[k][field] * 100), 0) / 100;
}
export function canDeposit(p: Pick<Person, "status">) {
  return !!p.status && !["suspended", "settled"].includes(p.status);
}
export function matches(name: string, query: string) {
  const n = normalized(name);
  return normalized(query)
    .split(/\s+/)
    .every((w) => n.includes(w));
}
export function depositWindow(year: number, month: number, today: string) {
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const min = year + "-01-01",
    max = today < last ? today : last;
  return { min, max, open: max >= min };
}

export const openWithdrawal = (w: Withdrawal) => w.status === "pending" || w.status === "approved";

export type WithdrawalList = "open" | "closed";
type WithdrawalPages = {
  pending: Withdrawal[];
  history: Withdrawal[];
  open?: string;
  closed?: string;
};

function cursor(rows: Withdrawal[], list: WithdrawalList) {
  const last = rows.at(-1);
  return last ? "?after=" + encodeURIComponent(last.id) + "&bucket=" + list + "&only=" + list : "?only=" + list;
}

// El resumen prioriza pendientes. Una página completa puede ocultar todo el historial.
export function withdrawalPage(rows: Withdrawal[]): WithdrawalPages {
  const pending = rows.filter(openWithdrawal);
  const history = rows.filter(w => !openWithdrawal(w));
  return {
    pending, history,
    open: pending.length === 200 ? cursor(pending, "open") : undefined,
    closed: rows.length === 200 ? cursor(history, "closed") : undefined,
  };
}

export function appendWithdrawals(previous: WithdrawalPages, list: WithdrawalList, rows: Withdrawal[]): WithdrawalPages {
  const ids = new Set([...previous.pending, ...previous.history].map(w => w.id));
  for (const row of rows) {
    if (ids.has(row.id) || openWithdrawal(row) !== (list === "open"))
      throw new Error("Los retiros cambiaron. Desliza para actualizar.");
    ids.add(row.id);
  }
  const key = list === "open" ? "pending" : "history";
  return {
    ...previous,
    [key]: previous[key].concat(rows),
    [list]: rows.length === 200 ? cursor(rows, list) : undefined,
  };
}
