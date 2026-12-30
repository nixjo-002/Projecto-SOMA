import type { MemberLoan } from "./types";

const cents = (n: number) => Math.round(n * 100);
export function loanTotals(loans: MemberLoan[]) {
  const sum = (key: "interestPaid" | "interestLeft" | "capitalLeft") =>
    loans.reduce((n, l) => n + cents(l[key]), 0);
  const paid = sum("interestPaid"),
    future = sum("interestLeft"),
    capital = sum("capitalLeft");
  return {
    paid: paid / 100,
    future: future / 100,
    projected: (paid + future) / 100,
    capital: capital / 100,
    balance: (capital + future) / 100,
  };
}

// Escenarios informativos. Nunca se usan para asignar pagos o modificar cargos.
export function repaymentOptions(
  loan: MemberLoan,
  loans: MemberLoan[],
  today: string,
  year: number,
) {
  const capital = cents(loan.capitalLeft),
    interest = cents(loan.interestLeft);
  const open = loan.installments.filter((i) => i.status !== "paid");
  const next = open[0];
  if (
    !next ||
    capital <= 0 ||
    loan.overdueInstallments ||
    open.some(
      (i) => i.status === "partial" || cents(i.pending) !== cents(i.total),
    ) ||
    open.reduce((s, i) => s + cents(i.capital), 0) !== capital ||
    open.reduce((s, i) => s + cents(i.interest), 0) !== interest
  )
    return null;
  const month = Number(next.period.slice(5, 7));
  const period = (offset: number) =>
    year + "-" + String(month + offset).padStart(2, "0");
  if (
    !Number.isInteger(month) ||
    month < 1 ||
    month + open.length > 13 ||
    open.some((i, k) => i.period !== period(k)) ||
    next.period < today.slice(0, 7)
  )
    return null;
  const future = open.filter((i) => i.period > today.slice(0, 7));
  const waived = future.reduce((n, i) => n + cents(i.interest), 0);
  const occupied = new Set(
    loans
      .filter((l) => l.id !== loan.id)
      .flatMap((l) => l.installments.map((i) => i.period)),
  );
  const extensions = [];
  const monthly = Math.round(Number((loan.original * loan.rate).toFixed(7)));
  if (open.every((i) => cents(i.interest) === monthly)) {
    for (let n = open.length + 1; n <= 13 - month && n <= capital; n++) {
      if (occupied.has(period(n - 1))) break;
      const base = Math.floor(capital / n);
      const rows = Array.from({ length: n }, (_, i) => ({
        period: period(i),
        capital: (i === n - 1 ? capital - base * (n - 1) : base) / 100,
        interest: monthly / 100,
      }));
      extensions.push({
        months: n,
        rows,
        extra: (monthly * n - interest) / 100,
        total: (capital + monthly * n) / 100,
        interest: (monthly * n) / 100,
      });
    }
  }
  return {
    payoff: (capital + interest - waived) / 100,
    waived: waived / 100,
    retained: (interest - waived) / 100,
    extensions,
  };
}

// El pendiente del servidor ya incluye la multa. La sumamos al saldo base solo una vez.
export function loanArrears(loans: Pick<MemberLoan, "installments">[]) {
  const late = loans
    .flatMap((l) => l.installments)
    .filter((r) => r.status === "overdue");
  const sum = (key: "pending" | "fine" | "growth") =>
    late.reduce((n, r) => n + cents(r[key] ?? 0), 0);
  return {
    count: late.length,
    known: late.every((r) => r.fine != null),
    days: Math.max(0, ...late.map((r) => r.daysOverdue ?? 0)),
    due: sum("pending") / 100,
    base: (sum("pending") - sum("fine")) / 100,
    fine: sum("fine") / 100,
    growth: sum("growth") / 100,
  };
}

/** La mora ya incluye las multas. Las cuotas de hoy todavía no están vencidas. */
export function loanSchedule(loans: MemberLoan[], today: string) {
  const late = loanArrears(loans);
  const totals = loanTotals(loans);
  const future = new Map<string, number>();
  let todayCents = 0;
  for (const loan of loans) {
    for (const row of loan.installments) {
      if (row.status === "paid" || row.status === "overdue" || row.pending <= 0) continue;
      if (row.dueDay === today) todayCents += cents(row.pending);
      if (row.dueDay > today) future.set(row.dueDay, (future.get(row.dueDay) ?? 0) + cents(row.pending));
    }
  }
  const nextDay = [...future.keys()].sort()[0];
  return {
    totals, late,
    dueToday: todayCents / 100,
    immediate: (cents(late.due) + todayCents) / 100,
    upcoming: [...future.values()].reduce((sum, value) => sum + value, 0) / 100,
    next: nextDay ? { day: nextDay, amount: future.get(nextDay)! / 100 } : null,
    balance: (cents(totals.balance) + (late.known ? cents(late.fine) : 0)) / 100,
  };
}
