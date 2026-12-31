import type { ForecastMonth, Goal, MyFinance, Obligation, Plan } from "./types";

export type Upcoming = {
  key: string;
  date: string;
  kind: "income" | "expense";
  description: string;
  amount: number;
  repeats: boolean;
  plan?: Plan;
  obligation?: Obligation;
  goal?: Goal;
  suggested?: number;
  future?: boolean;
};

// Solo los registros de la agenda tienen acciones. Una repetición prevista
// no permite confirmar por accidente el vencimiento activo de la serie.
export function agendaItems(data: Pick<MyFinance, "goals" | "obligations" | "plans">, today: string, month?: ForecastMonth): Upcoming[] {
  const includes = (date: string) => !month || date.startsWith(month.month)
    || (date < today && today.startsWith(month.month));
  const rows: Upcoming[] = [];
  const suggestions = new Map<string, number>();
  for (const saving of month?.savings ?? []) {
    if (saving.goalId && !suggestions.has(saving.goalId)) suggestions.set(saving.goalId, saving.amount);
  }
  for (const goal of data.goals?.goals ?? []) {
    const date = goal.target_on?.slice(0, 10);
    const suggested = suggestions.get(goal.id);
    if (month && !suggested && (!date || !includes(date))) continue;
    rows.push({ key: "g" + goal.id, date: date ?? "9999-12-31", kind: "expense",
      description: goal.name, amount: Number(goal.target_amount), repeats: false, goal, suggested });
  }
  for (const o of data.obligations) {
    const date = o.due_on.slice(0, 10);
    if (includes(date)) rows.push({ key: "o" + o.id, date, kind: o.kind, description: o.description,
      amount: Number(o.amount), repeats: o.frequency !== "one_time", obligation: o });
  }
  for (const p of data.plans ?? []) {
    const date = p.planned_on.slice(0, 10);
    if (p.status === "planned" && includes(date)) rows.push({ key: "p" + p.id, date, kind: p.kind,
      description: p.description, amount: Number(p.amount), repeats: false, plan: p });
  }
  for (const m of month?.movements ?? []) {
    if (!m.futureSeries) continue;
    rows.push({ key: "r" + m.obligationId + "/" + m.date, date: m.date, kind: m.amount < 0 ? "expense" : "income",
      description: m.description, amount: Math.abs(m.amount), repeats: true, future: true });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

export function agendaRows(all: Upcoming[], today: string, show: string, kind?: "expense" | "income") {
  return all.filter(i => kind
    ? !i.goal && i.kind === kind && (i.obligation ? i.obligation.reminder_due : i.date <= today)
    : show === "all" || (i.goal ? show === "goal" : i.kind === show))
    .map(item => ({ kind: "agenda" as const, item }));
}
