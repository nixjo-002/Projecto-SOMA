import type { ForecastMonth, MovementKind, Obligation, Plan } from "./types";

// Planificar de la PC, con la misma lógica que la app (mobile/src/member/MemberFinance.tsx `Planner`):
// la proyección mes a mes llega calculada del servidor (`outlook.months`, `forecast` en el backend:
// planes, pagos que se repiten, efectivo, lo que cada meta aparta al mes y los cobros de los grupos).
// Aquí solo se compara y se ordena: ninguna suma de dinero.

/** Nombre de cada concepto en «Cobros previstos de grupos». */
export const CONCEPT_LABEL: Record<string, string> = {
  fee: "Cuotas", adminFee: "Administración", agasajo: "Agasajo", loan_capital: "Capital de préstamos", loan_interest: "Interés de préstamos", activity: "Actividades",
};

/** Qué decir arriba de la proyección: si algo no alcanza, cuándo; si todo alcanza, lo más bajo. */
export type OutlookStatus =
  /** Tu parte en el banco queda en negativo después de un movimiento planificado. */
  | { kind: "short"; month: string; date: string; description: string; balance: number }
  /** El banco alcanza, pero no para lo que apartan las metas: el dinero libre queda en negativo. */
  | { kind: "reserved"; month: string; free: number }
  | { kind: "ok"; month: string; free: number };

export function outlookStatus(months: ForecastMonth[]): OutlookStatus | null {
  if (!months.length) return null;
  for (const m of months) {
    const short = m.movements.find((v) => v.balance < 0);
    if (short) return { kind: "short", month: m.month, date: short.date, description: short.description, balance: short.balance };
  }
  const reserved = months.find((m) => m.free < 0);
  if (reserved) return { kind: "reserved", month: reserved.month, free: reserved.free };
  const lowest = months.reduce((low, m) => (m.free < low.free ? m : low), months[0]);
  return { kind: "ok", month: lowest.month, free: lowest.free };
}

/**
 * Barras del dinero libre de cada mes. `split` es la parte del alto que va sobre la línea del cero
 * (1 si ningún mes queda en negativo); `size` es el alto de cada barra dentro de su lado (0 a 1).
 */
export function outlookBars(months: ForecastMonth[]) {
  const top = Math.max(0, ...months.map((m) => m.free));
  const bottom = Math.max(0, ...months.map((m) => -m.free));
  const split = top + bottom > 0 ? top / (top + bottom) : 1;
  return {
    split,
    bars: months.map((m) => ({
      month: m.month,
      free: m.free,
      negative: m.free < 0,
      size: m.free < 0 ? (bottom ? -m.free / bottom : 0) : top ? m.free / top : 0,
    })),
  };
}

export type AgendaItem = {
  key: string;
  date: string;
  kind: MovementKind;
  description: string;
  amount: number;
  repeats: boolean;
  late: boolean;
  category: string | null;
  plan?: Plan;
  obligation?: Obligation;
};

/** La agenda de la app: pagos e ingresos pendientes y planes, juntos y en orden de fecha, por mes. */
export function agendaMonths(obligations: Obligation[], plans: Plan[] | null, today: string) {
  const items: AgendaItem[] = [
    ...obligations.map((o) => ({
      key: `o${o.id}`, date: o.due_on.slice(0, 10), kind: o.kind, description: o.description, amount: Number(o.amount),
      repeats: o.frequency !== "one_time", late: o.due_on.slice(0, 10) < today, category: o.category_name ?? null, obligation: o,
    })),
    ...(plans ?? []).filter((p) => p.status === "planned").map((p) => ({
      key: `p${p.id}`, date: p.planned_on.slice(0, 10), kind: p.kind, description: p.description, amount: Number(p.amount),
      repeats: false, late: p.planned_on.slice(0, 10) < today, category: p.category_name ?? null, plan: p,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description, "es"));
  const months: { month: string; items: AgendaItem[] }[] = [];
  for (const item of items) {
    // Lo atrasado se cuenta hoy: va con el mes actual, primero.
    const month = (item.late ? today : item.date).slice(0, 7);
    const last = months[months.length - 1];
    if (last?.month === month) last.items.push(item);
    else months.push({ month, items: [item] });
  }
  return months;
}
