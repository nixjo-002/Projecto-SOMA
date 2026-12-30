import { filterCash, type CashView, type CashPeriod } from "./types";
import { money, shortDay } from "../member/format";

export type CashFilter = "all" | "overdue" | "clear" | "unpaid" | "partial" | "complete";

export function cashMonth(data: CashView, selection?: string) {
  if (selection === "cycle" || !data.months?.length) return undefined;
  const year = data.group.cycleYear;
  const today = data.today.slice(0, 7);
  const base = today < year + "-01" ? year + "-01" : today > year + "-12" ? year + "-12" : today;
  return data.months.find(m => m.period === selection) ?? data.months.find(m => m.period === base);
}

// Hermes puede preparar las reglas del idioma en cada llamada a localeCompare.
let names: Intl.Collator | undefined;

// Solo se recuerda el orden alfabético del grupo. Los saldos y las prioridades
// siempre se leen de la respuesta actual, incluso si cambió el orden del servidor.
export function createCashNameOrder() {
  let positions = new Map<string, number>();
  return (members: CashView["members"]) => {
    const unique = new Set(members.map(row => row.name));
    if (positions.size !== unique.size || members.some(row => !positions.has(row.name))) {
      const compare = (names ??= new Intl.Collator("es")).compare;
      const sorted = [...unique].sort(compare);
      positions = new Map(sorted.map((name, index) => [name, index]));
    }
    return positions;
  };
}

export function cashRows(data: CashView, filter: CashFilter, period?: string, nameOrder = createCashNameOrder()) {
  if (!period) return filterCash(data.members, "", filter === "overdue" || filter === "clear" ? filter : "all");
  const positions = nameOrder(data.members);
  const rank = (p?: CashPeriod) => !p ? 4 : p.overdue ? 0 : !p.pending ? 3 : p.applied ? 1 : 2;
  return data.members.filter(row => {
    const p = row.periods?.[period];
    if (filter === "unpaid") return !!p?.pending && !p.applied;
    if (filter === "partial") return !!p?.pending && p.applied > 0;
    if (filter === "complete") return !!p && !p.pending;
    return true;
  }).sort((a, b) => rank(a.periods?.[period]) - rank(b.periods?.[period]) || positions.get(a.name)! - positions.get(b.name)!);
}

export function periodDetail(p?: CashPeriod) {
  if (!p) return "Sin cargos este mes";
  const day = p.lastDay ? " · " + shortDay(p.lastDay) + " " + p.lastDay.slice(0, 4) : "";
  if (!p.pending) return "Pagado" + day;
  const next = p.dueAmount && p.dueAmount < p.pending ? money(p.dueAmount) + " vencen el " : "Vence el ";
  const due = p.overdue ? "Vencido " + money(p.overdue) : p.dueDay ? next + shortDay(p.dueDay) : "Pendiente";
  if (!p.applied) return due;
  const label = p.adminApplied === p.applied ? "Solo administración" : "Pago parcial";
  return label + " · " + money(p.applied) + (p.total ? " de " + money(p.total) : "") +
    "\n" + due + (day ? "\nÚltimo pago" + day : "");
}

/** La fila identifica el estado. Las fechas y el reparto se consultan en la ficha. */
export function rowStatus(entry?: CashPeriod) {
  if (!entry) return "Sin cargos";
  if (!entry.pending) return "Mes cubierto";
  if (entry.overdue) return entry.applied ? "Parcial · En mora" : "En mora";
  if (!entry.applied) return "Sin pago";
  const concept = entry.adminApplied === entry.applied ? "Gestión" : "Abono";
  return concept + " · " + money(entry.applied);
}
