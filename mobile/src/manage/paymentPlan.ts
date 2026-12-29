import { parseAmount } from "../member/finance/input";
export type Line = { id: string; type?: string; label: string; day: string; period: string; base: number; fine: number };
export type PaymentInfo = {
  groupId?: string;
  family?: { head: string; people: { id: string; name: string; lines: Line[] }[] };
  savings?: SavingsOptions;
  deposits?: { year: number; december: boolean; extraMin?: number; extraUntil?: string };
  name: string;
  today: string;
  lines: Line[];
  receipts: { id: string; amount: number | null; day?: string; bank?: string; reference?: string }[];
};
export const cents = (value: string) => Math.round((parseAmount(value) ?? 0) * 100);
// El total exigible no cambia al editar el reparto ni incluye anticipos.
export function dueBreakdown(lines: Line[], today: string) {
  let total = 0;
  let fines = 0;
  for (const line of lines) {
    if (line.day > today) continue;
    total += line.base + line.fine;
    fines += line.type === "fine" ? line.base : line.fine;
  }
  return { total, fines };
}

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
export function lineError(line: Line, value: string) {
  const input = value.trim();
  const amount = cents(input);
  if (amount > line.base + line.fine) return "limit";
  if (!amount && input && !/^0+([.,]0{1,2})?$/.test(input)) return "format";
  return null;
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
    if (lineError(line, input)) invalid = true;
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
    const due = person.lines.reduce((sum, line) => line.day > today ? sum :
      sum + Math.max(0, line.base + line.fine - cents(values[line.id] ?? "")), 0);
    const advance = part.items.reduce((sum, item) => item.day > today ? sum + item.cents : sum, 0);
    return { ...person, ...part, subtotal: total - part.left, due, advance };
  });
  const shared = sections.slice(1).some(section => section.items.length > 0);
  const priority = shared && sections[0].due > 0;
  const items = sections.flatMap(section => section.items.map(item => ({
    ...item, owner: shared ? section.id : undefined,
  })));
  const left = total - sections.reduce((sum, section) => sum + section.subtotal, 0);
  const allIds = people.flatMap(person => person.lines.map(line => line.id));
  const linked = !!info?.family?.head && new Set(people.map(person => person.id)).size === people.length;
  const duplicate = new Set(allIds).size !== allIds.length;
  const invalid = duplicate || sections.some(section => section.invalid) || (shared && !linked);
  return {
    sections, shared, priority, values, items, left, invalid, today, linked, duplicate,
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

// El administrador elige una sola persona. No se redistribuyen abonos previos.
export function fillDue(plan: ReturnType<typeof paymentDistribution>, personId: string) {
  const section = plan.sections.find(person => person.id === personId);
  if (!section || plan.invalid || plan.left <= 0 || !section.due) return null;
  if (section !== plan.sections[0] && (!plan.linked || plan.sections[0].due)) return null;
  const values = { ...plan.values };
  let available = plan.left;
  const due = section.lines.filter(line => line.day <= plan.today)
    .sort((a, b) => a.day.localeCompare(b.day));
  for (const line of due) {
    if (!available) break;
    const value = values[line.id] ?? "";
    const target = quickAmount(line, value, available);
    const added = target - cents(value);
    if (added <= 0) continue;
    values[line.id] = (target / 100).toFixed(2);
    available -= added;
  }
  return available < plan.left ? values : null;
}

// Mostrar el mes elegido no autoriza a distribuir anticipos. El administrador
// sigue eligiendo cada cargo y cada persona, incluso si el importe coincide.
export function paymentWindow(lines: Line[], today: string, period?: string) {
  const focus = period ?? (lines.some(l => l.day <= today) ? undefined : lines[0]?.period);
  const visible = lines.filter(l => l.day <= today || l.period === focus);
  return { focus, visible, hasOther: visible.length !== lines.length };
}

// Los valores de cada línea son saldos vivos en centavos, ya netos de abonos previos.
export function periodBalances(lines: Line[], values: Record<string, string>) {
  const months = new Map<string, { period: string; assigned: number; remaining: number }>();
  for (const line of lines) {
    const month = months.get(line.period) ?? { period: line.period, assigned: 0, remaining: 0 };
    const assigned = cents(values[line.id] ?? "");
    month.assigned += assigned;
    month.remaining += line.base + line.fine - assigned;
    months.set(line.period, month);
  }
  return [...months.values()].filter(month => month.assigned > 0 && month.remaining >= 0);
}

export type PaymentSource = "manual" | "camera" | "gallery";

// Una consulta de un intento anterior nunca debe abrir el selector de fotos.
export function initialPhotoSource(source: PaymentSource | undefined, info: PaymentInfo | undefined,
  hasAttempt: boolean, hasReceipt: boolean) {
  if (!source || source === "manual" || !info?.groupId || hasAttempt || hasReceipt) return null;
  return info.lines.length || info.family?.people.some(person => person.lines.length) ? source : null;
}

export function depositChoices(options: PaymentInfo["deposits"], amount: number, day: string) {
  const valid = Number.isSafeInteger(amount) && amount > 0;
  return {
    extra: valid && options?.extraMin !== undefined && amount >= options.extraMin &&
      !!options.extraUntil && day.startsWith(options.year + "-") && day.slice(0, 7) <= options.extraUntil,
    december: valid && !!options?.december && day.startsWith(options.year + "-12-"),
  };
}
