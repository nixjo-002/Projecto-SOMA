// Forma de GET /api/mobile/manage/groups/:slug/cash y .../members/:id
// (frontend/src/lib/mobileCashView.ts y mobileGateway.ts). El servidor calcula; la app dibuja.
import { type MemberGroupView } from "../member/types";

export type CashMemberState = "overdue" | "due" | "clear";
export type CashPeriod = { finePending?: number; finePaid?: number; total?: number; dueAmount?: number; adminApplied: number; applied: number; pending: number; overdue: number; lastDay: string | null; dueDay: string | null };
export type CashMonth = { period: string; applied: number; pending: number; complete: number; partial: number; assigned: number };
export type CashMemberRow = {
  periods?: Record<string, CashPeriod>;
  avatar?: string | null;
  id: string;
  name: string;
  status: string;
  isSoma: boolean;
  isExtra: boolean;
  state: CashMemberState;
  overdueTotal: number;
  overdueFines: number;
  overdueCount: number;
  overdueSince: string | null;
  next: { dueDay: string; total: number } | null;
  total: number;
  loanLeft: number;
};
export type CashView = {
  group: { id: string; name: string; slug: string; cycleYear: number };
  asOf: string;
  today: string;
  totals: { overdueTotal: number; overdueFines: number; overdueMembers: number; openTotal: number; clearMembers: number; members: number };
  months?: CashMonth[];
  members: CashMemberRow[];
};
export type CashMemberDetail = { periods?: Record<string, CashPeriod>; hasFamily?: boolean; member: { id: string; name: string; status: string }; view: MemberGroupView };

export const cashRequest = (slug: string) => ({ path: `manage/groups/${encodeURIComponent(slug)}/cash`, key: `cash-${slug}` });
export const cashMemberRequest = (slug: string, id: string) => ({
  path: `manage/groups/${encodeURIComponent(slug)}/members/${encodeURIComponent(id)}`,
  key: `cash-${slug}-${id}`,
});

const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Índice de esta lectura. El orden y los saldos provienen de las filas actuales.
export function cashSearch(rows: CashMemberRow[]) {
  let names: string[] | undefined;
  return (query: string) => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    if (!words.length) return rows;
    const index = names ??= rows.map(row => plain(row.name));
    return rows.filter((_, i) => words.every(word => index[i].includes(word)));
  };
}

/** Filtro y búsqueda de la lista (sin acentos ni mayúsculas, por cualquier parte del nombre). */
export function filterCash(rows: CashMemberRow[], query: string, filter: "all" | "overdue" | "clear") {
  const matches = rows.filter(row => filter === "all" || row.state === filter);
  return query.trim() ? cashSearch(matches)(query) : matches;
}

export function initials(name: string) {
  // «Apellidos - Nombres»: primera letra del primer nombre y del primer apellido.
  const [last = "", first = ""] = name.split(" - ");
  return ((first.trim()[0] ?? "") + (last.trim()[0] ?? "")).toUpperCase() || "?";
}
