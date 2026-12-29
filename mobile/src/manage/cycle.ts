export type Charge = {
  id: string;
  member: string;
  name: string;
  label: string;
  period: string;
  due: string;
  gift: boolean;
  paid: number;
  pending: number;
  fine: number;
  finePaid: number;
  settled: boolean;
};
export type Balances = { year: number; today: string; lines: Charge[] };
export const normalized = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function balanceRows(data: Balances, period: string, query: string) {
  const words = normalized(query).split(/\s+/).filter(Boolean);
  const people = new Map<
    string,
    { id: string; name: string; lines: Charge[]; paid: number; pending: number; fine: number; finePaid: number }
  >();
  for (const line of data.lines) {
    if (
      period &&
      line.period !== period &&
      !(line.gift && line.period <= period && line.due.slice(0, 7) >= period)
    )
      continue;
    if (words.length && !words.every((w) => normalized(line.name).includes(w))) continue;
    const row = people.get(line.member) ?? {
      id: line.member,
      name: line.name,
      lines: [] as Charge[],
      paid: 0,
      pending: 0,
      fine: 0,
      finePaid: 0,
    };
    row.lines.push(line);
    row.paid += line.paid + line.finePaid;
    row.pending += line.pending + line.fine;
    row.fine += line.fine;
    row.finePaid += line.finePaid;
    people.set(line.member, row);
  }
  return [...people.values()].sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name, "es"));
}
export type Concept = "fee" | "adminFee" | "agasajo";
export type Plan = {
  feeMonths: number[];
  adminFeeMonths: number[];
  agasajo: boolean;
  members: Record<string, Concept[]>;
};
export type Person = { id: string; name: string; allowed: Concept[]; inactive: boolean; isSoma: boolean };
export type Editor = {
  year: number;
  version: string;
  initial: Plan;
  members: Person[];
  terms: Record<
    Concept,
    { enabled: boolean; amount: number; dueDay: number; skipDecember?: boolean; dueMonth?: number }
  >;
};
export function selection(plan: Plan, people: Person[], type: Concept, enable: boolean) {
  const members = { ...plan.members };
  for (const person of people) {
    if (person.inactive || !person.allowed.includes(type)) continue;
    const types = members[person.id] ?? [];
    members[person.id] = enable ? [...new Set([...types, type])] : types.filter((t) => t !== type);
  }
  return { ...plan, members };
}
