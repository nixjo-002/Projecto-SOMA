import { normalized } from "./cycle";

export type Person = { id: string; name: string };
export type Charge = {
  id: string;
  type: string;
  label: string;
  period: string;
  day: string;
  amount: number;
  fine: number;
  loan?: string;
};
export type Individual = {
  version: string;
  day: string;
  name: string;
  status: string;
  fee: number;
  agasajo: number;
  paidFines: number;
  months: { period: string }[];
  charges: Charge[];
  people: Person[];
  history: { id: string; type: string; at: string; undone: boolean }[];
};
export type Ledger = Person & {
  fee: number;
  interest: number;
  agasajo: number;
  eligible: number;
  extra?: number;
  reward?: number;
  recovery?: number;
  used?: number;
  total: number;
  paid: number;
  remaining: number;
  overpaid: number;
  debt: number;
  story?: { title: string; text: string; amount?: number }[];
  drift: number;
  future?: number;
  debited?: number;
  phone: boolean;
};
export type Payout = {
  id: string;
  userId: string;
  name: string;
  method: string;
  reference: string;
  date: string;
  amount: number;
  proof: boolean;
  reversed?: string;
  reason?: string;
  notification?: string;
  beneficiary?: string;
  items?: { period: string; type: string; amount: number }[];
};
export type Capital = {
  pool: number;
  fund: { before: number; covered: number; after: number };
  ranking: { userId: string; fullName: string; interestPaid: number; warning?: string; prize: number }[];
  rewards: { mode?: string; winners: { userId: string; percent?: number; amount?: number }[]; error?: string };
  ventures: { key: string; title: string; pending: number; coverable: number; covered: number }[];
};
export type Annual = {
  year: number;
  version: string;
  key: string;
  status: "draft" | "frozen";
  mode: string;
  selected: string[];
  cash: number;
  totals: { entitlement: number; paid: number; remaining: number };
  members: Ledger[];
  payouts: Payout[];
  capital?: Capital;
  allowed: boolean;
  next: { title: string; detail: string };
  interest: { current: number; future: number; fee: number; agasajo: number };
};
export const methodLabel: Record<string, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  other: "Otro",
  fund: "Descuento del fondo",
};
export const concepts: Record<string, string> = {
  fee: "Cuota",
  adminFee: "Gestión",
  agasajo: "Agasajo",
  loan_interest: "Interés",
  loan_capital: "Capital",
  loan_payment: "Préstamo",
  fine: "Multa",
  extra: "Ahorro extra",
  reward: "Premio",
  recovery: "Recuperación",
  interest: "Interés",
};
export function decimal(text: string) {
  return /^\d+(?:[.,]\d{1,2})?$/.test(text.trim()) ? Number(text.replace(",", ".")) : NaN;
}
export function total(rows: Charge[]) {
  return rows.reduce((sum, c) => sum + Math.round(c.amount * 100), 0) / 100;
}
export function availableActions(rows: Charge[]) {
  const loan = rows[0]?.loan;
  return {
    omit: !!rows.length && rows.every((c) => ["fee", "agasajo", "adminFee"].includes(c.type)),
    waive: !!loan && rows.every((c) => c.type === "loan_interest" && c.loan === loan),
    consolidate: !!loan && rows.every((c) => c.type === "loan_capital" && c.loan === loan),
  };
}

// La búsqueda y los filtros se aplican a todos los socios antes de limitar
// cuántas filas dibuja el diálogo. Se mantiene el orden de la liquidación.
export function closingSearch(members: Ledger[]) {
  let names: string[] | undefined;
  return (term: string, filter: string) => {
    const words = normalized(term).split(/\s+/).filter(Boolean);
    if (!words.length && filter === "all") return members;
    if (words.length) names ??= members.map(member => normalized(member.name));
    return members.filter((r, i) =>
      (filter === "all" || (filter === "pending" ? r.remaining > 0 : r.debt > 0)) &&
      words.every(word => names![i].includes(word)));
  };
}
