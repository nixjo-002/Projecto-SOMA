// Copia de mobile/src/member/loanOptions.ts: la web y la app proponen las mismas opciones
// de liquidar o ampliar un préstamo. Escenarios informativos: el backend vuelve a calcular
// todo (loans/loan-changes.service.ts quoteChange) y rechaza la solicitud si no coincide.
import { toCents } from '@/utils/money';
import type { MobileLoan } from './mobileMemberView';

type FineFields = 'fine' | 'daysOverdue' | 'growth' | 'breakdown';
type LoanRow = MobileLoan['installments'][number];
/** Igual que en la app: los datos de multa pueden faltar (copias antiguas). */
export type MemberLoan = Omit<MobileLoan, 'installments'> & {
    installments: Array<Omit<LoanRow, FineFields> & Partial<Pick<LoanRow, FineFields>>>;
};
const cents = (n: number) => toCents(n);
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
  const monthly = toCents((loan.original * loan.rate) / 100);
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
