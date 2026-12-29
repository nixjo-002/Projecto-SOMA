import { fromCents, toCents } from '../common/money';

/** Nombre corto de cada concepto, para decir qué pagó el socio. */
const CONCEPT: Record<string, string> = {
  fee: 'Cuota',
  agasajo: 'Agasajo',
  adminFee: 'Administración',
  loan_capital: 'Capital',
  loan_interest: 'Interés',
  loan_payment: 'Préstamo',
  fine: 'Multa',
  extra_activity: 'Actividad',
  extra_savings: 'Ahorro extra',
};

export interface PaymentAllocation {
  member: string | null;
  period: string | null;
  type: string;
  amount: number;
  fine: number;
  charge: number;
}

export interface PaymentLine {
  concept?: string;
  member?: string;
  period?: string;
  label: string;
  amount: number;
  partial?: boolean;
}

export function paymentBreakdown(
  allocations: PaymentAllocation[],
  total: string,
): PaymentLine[] {
  const lines: PaymentLine[] = [];
  const family = new Set(allocations.map((a) => a.member)).size > 1;
  let remaining = toCents(total);
  for (const a of allocations) {
    const paid = toCents(a.amount);
    remaining -= paid;
    // Una multa independiente ya es el cargo completo.
    const fine = a.type === 'fine' ? 0 : toCents(a.fine);
    const base = paid - fine;
    const context = {
      member: family ? (a.member ?? 'Socio sin nombre') : undefined,
      period: a.period ?? undefined,
    };
    if (base)
      lines.push({
        ...context,
        concept: a.type,
        label: CONCEPT[a.type] ?? a.type,
        amount: fromCents(base),
        partial: base > 0 && base < toCents(a.charge),
      });
    if (fine)
      lines.push({
        ...context,
        concept: 'fine',
        label: 'Multa',
        amount: fromCents(fine),
      });
  }
  if (remaining)
    lines.push({
      label: remaining > 0 ? 'Sin asignar' : 'Diferencia por revisar',
      amount: fromCents(remaining),
    });
  return lines;
}
