export type Month = {
  month: string;
  opening: number;
  closing: number;
  income: number;
  outflow: number;
  lent: number;
  transferred: number;
};
type Coverage = { period: string; type: string; billed: string; paid: string };
type Receipt = { day: string; via: "payment" | "savings"; amount: string };
type Destinations = {
  toFund: boolean;
  fines: (Receipt & { concept: string; member: string | null })[];
  administration?: {
    automatic: boolean;
    since: string | null;
    recipient: string | null;
    payouts: {
      period: string;
      day: string;
      recipient: string | null;
      total: string;
      matched: boolean;
      paid: string;
      savings: string;
      fund: string;
      outstanding: string;
    }[];
    receipts: (Receipt & { period: string })[];
    unsettled: { period: string; total: string; paid: string; cut: string | null }[];
  };
};
export type Report = {
  year: number;
  today: string;
  physical: number;
  capital: number;
  books: boolean;
  loans: boolean;
  after: number;
  months: Month[];
  coverage: Coverage[];
  destinations?: Destinations;
};
const concepts: Record<string, string> = {
  fee: "Cuotas",
  Cuota: "Cuotas",
  adminFee: "Gestión",
  admin_fee: "Gestión",
  agasajo: "Agasajo",
  Agasajo: "Agasajo",
  loan_payment: "Cuotas de préstamo",
  loan_capital: "Capital de préstamos",
  loan_interest: "Intereses",
  fine: "Multas",
  extra_activity: "Actividades",
  extra_savings: "Ahorro extra",
};
export const concept = (key: string) => concepts[key] ?? "Otros cargos";
export function range(period: string) {
  const [year, month] = period.split("-").map(Number);
  return { from: period + "-01", to: period + "-" + new Date(Date.UTC(year, month, 0)).getUTCDate() };
}
export function reportMonth(today: string, year: number) {
  return Math.max(0, Math.min(11, (Number(today.slice(0, 4)) - year) * 12 + Number(today.slice(5, 7)) - 1));
}
export const cents = (n: string | number) => Math.round(Number(n) * 100);
export function summarize(report: Report, period: string) {
  const byConcept = new Map<string, { paid: number; billed: number }>();
  let billed = 0,
    paid = 0,
    capital = 0;
  for (const c of report.coverage) {
    const b = cents(c.billed),
      p = cents(c.paid);
    if (["loan_capital", "loan_payment"].includes(c.type)) capital += b - p;
    if (!c.period.startsWith(period) || (!b && !p)) continue;
    const label = concept(c.type);
    const item = byConcept.get(label) ?? { billed: 0, paid: 0 };
    item.billed += b;
    item.paid += p;
    byConcept.set(label, item);
    billed += b;
    paid += p;
  }
  const months = report.months.filter((m) => m.month.startsWith(period));
  const sum = (key: "income" | "outflow" | "lent" | "transferred") =>
    months.reduce((n, m) => n + cents(m[key]), 0);
  const admin = report.destinations?.administration;
  const payouts = admin?.payouts.filter((r) => r.period.startsWith(period)) ?? [];
  const receipts = admin?.receipts.filter((r) => r.period.startsWith(period)) ?? [];
  const waiting = admin?.unsettled.filter((r) => r.period.startsWith(period)) ?? [];
  const fines = report.destinations?.fines.filter((r) => r.day.startsWith(period) && cents(r.amount) > 0) ?? [];
  const covered = byConcept.get("Gestión");
  return {
    byConcept,
    billed,
    paid,
    capital,
    opening: months[0].opening,
    closing: months[months.length - 1].closing,
    income: sum("income"),
    outflow: sum("outflow"),
    lent: sum("lent"),
    transferred: sum("transferred"),
    fines,
    penalty: fines.reduce((n, r) => n + cents(r.amount), 0),
    admin:
      admin && (covered || payouts.length || receipts.length)
        ? { ...admin, payouts, receipts, waiting, covered, sent: payouts.reduce((n, r) => n + cents(r.total), 0) }
        : null,
  };
}
export type RecordRow = {
  id: string;
  day: string;
  amount: number;
  paid: number;
  out: boolean;
  recoverable: boolean;
  description: string;
  owner: string | null;
  name: string | null;
  savings: { id: string; amount: number; name: string }[];
};
export const outstanding = (r: RecordRow) => (r.recoverable ? Math.max(0, cents(r.amount) - cents(r.paid)) : 0);
export function groupDebts(rows: RecordRow[]) {
  const groups = new Map<string, { name: string; items: RecordRow[]; total: number }>();
  for (const row of rows) {
    const debt = outstanding(row);
    if (!debt) continue;
    const key = row.owner ? "owner:" + row.owner : "row:" + row.id;
    const group = groups.get(key) ?? {
      name: row.name || "Sin asignar · " + row.description,
      items: [] as RecordRow[],
      total: 0,
    };
    group.items.push(row);
    group.total += debt;
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort((a, b) => b.total - a.total);
}
