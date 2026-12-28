import { filterCash, type CashView, type CashPeriod } from "./types";
import { money, shortDay } from "../member/format";

export type CashFilter = "all" | "overdue" | "clear" | "pending" | "complete";

export function cashMonth(data: CashView, selection?: string) {
  if (selection === "cycle" || !data.months?.length) return undefined;
  const year = data.group.cycleYear;
  const today = data.today.slice(0, 7);
  const base = today < year + "-01" ? year + "-01" : today > year + "-12" ? year + "-12" : today;
  return data.months.find(m => m.period === selection) ?? data.months.find(m => m.period === base);
}

export function cashRows(data: CashView, query: string, filter: CashFilter, period?: string) {
  if (!period) return filterCash(data.members, query, filter === "overdue" || filter === "clear" ? filter : "all");
  const rank = (p?: CashPeriod) => !p ? 4 : p.overdue ? 0 : !p.pending ? 3 : p.applied ? 1 : 2;
  return filterCash(data.members, query, "all").filter(row => {
    const p = row.periods?.[period];
    if (filter === "pending") return !!p?.pending;
    if (filter === "complete") return !!p && !p.pending;
    return true;
  }).sort((a, b) => rank(a.periods?.[period]) - rank(b.periods?.[period]) || a.name.localeCompare(b.name, "es"));
}

export function periodDetail(p?: CashPeriod) {
  if (!p) return "Sin cargos este mes";
  const day = p.lastDay ? " · Último pago " + shortDay(p.lastDay) + " " + p.lastDay.slice(0, 4) : "";
  if (!p.pending) return "Pagado" + day;
  const due = p.overdue ? "Vencido " + money(p.overdue) : p.dueDay ? "Vence el " + shortDay(p.dueDay) : "Pendiente";
  if (!p.applied) return due;
  const label = p.adminApplied === p.applied ? "Administración pagada " : "Abono de ";
  return label + money(p.applied) + day + " · " + due;
}
