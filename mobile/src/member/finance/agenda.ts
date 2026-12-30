import type { ForecastMonth, Goal, MyFinance, Obligation, Plan } from "./types";

type Upcoming = {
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
  for (const goal of data.goals?.goals ?? []) {
    const date = goal.target_on?.slice(0, 10);
    const suggested = month?.savings.find(s => s.goalId === goal.id)?.amount;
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
