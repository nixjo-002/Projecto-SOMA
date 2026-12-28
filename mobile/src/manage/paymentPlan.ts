import { parseAmount } from "../member/finance/input";
export type Line = { id: string; type?: string; label: string; day: string; period: string; base: number; fine: number };
export type PaymentInfo = {
  groupId?: string;
  family?: { head: string; people: { id: string; name: string; lines: Line[] }[] };
  savings?: SavingsOptions;
  name: string;
  today: string;
  lines: Line[];
  receipts: { id: string; amount: number | null; bank?: string; reference?: string }[];
};
export const cents = (value: string) => Math.round((parseAmount(value) ?? 0) * 100);
export function suggest(lines: Line[], today: string, total: number) {
  const values: Record<string, string> = {};
  for (const line of lines) {
    if (line.day > today || !total) continue;
    const part = Math.min(total, line.base + line.fine);
    values[line.id] = (part / 100).toFixed(2);
    total -= part;
  }
  return values;
}
export function allocation(lines: Line[], total: number, values: Record<string, string>) {
  let left = total,
    balance = 0,
    invalid = false;
  const items = [];
  for (const line of lines) {
    const input = values[line.id]?.trim() ?? "";
    const part = cents(input);
    const max = line.base + line.fine;
    if (part > max || (!part && input && !/^0+([.,]0{1,2})?$/.test(input))) invalid = true;
    left -= part;
    balance += max - part;
    if (part) items.push({ ...line, cents: part });
  }
  return { items, left, balance, invalid, valid: !invalid && total > 0 && left === 0 };
}

export type SavingsOptions = { people: { id: string; name: string }[]; ids: string[] };

export function savingsLines(data: PaymentInfo) {
  const allowed = new Set(data.savings?.ids);
  return data.lines.filter(line => allowed.has(line.id))
    .sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
}

// El monto sobrante queda sin asignar hasta que el administrador elija cada cargo.
export function paymentDistribution(info: PaymentInfo | undefined, sender: string, total: number, edits: Record<string, string> | null) {
  const own = info?.lines ?? [];
  const today = info?.today ?? "";
  const values = edits ?? suggest(own, today, total);
  const people = [{ id: sender, name: info?.name ?? "", lines: own }, ...(info?.family?.people ?? [])];
  const sections = people.map(person => {
    const part = allocation(person.lines, total, values);
    return { ...person, ...part, subtotal: total - part.left };
  });
  const shared = sections.slice(1).some(section => section.items.length > 0);
  const priority = shared && own.some(line => line.day <= today && cents(values[line.id] ?? "") !== line.base + line.fine);
  const items = sections.flatMap(section => section.items.map(item => ({
    ...item, owner: shared ? section.id : undefined,
  })));
  const left = total - sections.reduce((sum, section) => sum + section.subtotal, 0);
  const invalid = sections.some(section => section.invalid) ||
    new Set(items.map(item => item.id)).size !== items.length ||
    (shared && (!info?.family?.head || new Set(people.map(person => person.id)).size !== people.length));
  return {
    sections, shared, priority, values, items, left, invalid,
    familyHead: shared ? info?.family?.head : undefined,
    valid: !invalid && !priority && total > 0 && left === 0,
  };
}

// Solo para el cargo elegido por el administrador. Nunca reparte entre personas.
export function quickAmount(line: Line, current: string, remaining: number) {
  const assigned = cents(current);
  const capacity = line.base + line.fine;
  return Math.max(0, Math.min(capacity, assigned + Math.max(0, remaining)));
}
