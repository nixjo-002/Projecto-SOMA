type Entry = { id: string; type?: string; amount: number; fine: number };

export function breakdown(entries: Entry[]) {
  const totals = new Map<string, number>();
  function add(label: string, cents: number) {
    if (cents) totals.set(label, (totals.get(label) ?? 0) + cents);
  }
  for (const { type, amount, fine } of entries) {
    const label = type === "loan_capital" ? "Capital" : type === "loan_interest" ? "Intereses"
      : type === "fine" ? "Multas" : type === "loan_payment" ? "Cuota de préstamo" : "Otros cargos";
    add(label, amount - fine);
    add("Multas", fine);
  }
  return Array.from(totals);
}

export function asCents(value: number) {
  return Math.round(value * 100);
}

export function reconciles(total: number, entries: Entry[]) {
  return Number.isSafeInteger(total) && total >= 0 &&
    new Set(entries.map(e => e.id)).size === entries.length &&
    entries.every(e => e.id && Number.isSafeInteger(e.amount) && e.amount > 0 &&
      Number.isSafeInteger(e.fine) && e.fine >= 0 && e.fine <= e.amount) &&
    entries.reduce((sum, e) => sum + e.amount, 0) === total;
}

export function reversalEntries(lines: Entry[]) {
  return lines.map(line => ({ ...line, amount: asCents(line.amount), fine: asCents(line.fine) }));
}
