import { normalized } from "./cycle";

// El índice pertenece a una sola lista. Conserva la búsqueda por subcadena
// de Cartera y Cuotas, incluida la posición de los espacios.
export function portfolioSearch<T extends { name: string }>(rows: T[]) {
  let names: string[] | undefined;
  return (query: string) => {
    if (!query) return rows;
    const needle = normalized(query);
    const index = names ??= rows.map(row => normalized(row.name));
    return rows.filter((_, i) => index[i].includes(needle));
  };
}

export type Contract = {
  id: string;
  member: string;
  name: string;
  status: string;
  start: string;
  original: number;
  rate: number;
  months: number;
  max: number;
  active: boolean;
  revision?: string;
  capital: number;
  paidCount: number;
  hasPayments: boolean;
  partial: boolean;
  overdue: number;
  next?: string;
  regular?: { owner: boolean; minimum: number; paid: number; total: number };
};
export type Line = {
  id: string;
  loan?: string;
  member: string;
  name?: string;
  period: string;
  due: string;
  type: string;
  waived: boolean;
  paid: number;
  pending: number;
  fine?: {
    registered: boolean;
    pending: number;
    paid: number;
    days: number;
    steps: { label: string; formula: string; amount: number }[];
  };
};
export type Portfolio = {
  year: number;
  period: string;
  today: string;
  available: number;
  capital: number;
  rate: number;
  day: number;
  limit: number;
  max: number;
  members: { id: string; name: string; active: boolean }[];
  books: boolean;
  loans: Contract[];
  lines: Line[];
  interest: { paid: number; expected: number } | null;
  collections: number[];
};
export type Installment = {
  id: string;
  member: string;
  name: string;
  loan?: string;
  period: string;
  due: string;
  paid: number;
  pending: number;
  lines: Line[];
};
export function installments(lines: Line[]) {
  const groups = new Map<string, Installment>();
  for (const l of lines) {
    const id = [l.member, l.loan, l.period.slice(0, 7), l.due].join("/");
    const row = groups.get(id) ?? {
      id,
      member: l.member,
      name: l.name || "Socio fuera del listado",
      loan: l.loan,
      period: l.period.slice(0, 7),
      due: l.due,
      paid: 0,
      pending: 0,
      lines: [] as Line[],
    };
    row.lines.push(l);
    row.paid =
      (Math.round(row.paid * 100) + Math.round(l.paid * 100) + Math.round((l.fine?.paid || 0) * 100)) / 100;
    row.pending =
      (Math.round(row.pending * 100) + Math.round(l.pending * 100) + Math.round((l.fine?.pending || 0) * 100)) /
      100;
    groups.set(id, row);
  }
  return Array.from(groups.values()).sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
}
export const loanStatus = (status: string) =>
  ({
    active: "Activo",
    approved: "Aprobado",
    pending: "Pendiente",
    paid: "Pagado",
    rejected: "Rechazado",
    cancelled: "Cancelado",
  })[status] || "Histórico";
